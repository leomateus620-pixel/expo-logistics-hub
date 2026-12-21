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

describe("Opções unificadas do relatório", () => {
  const range = { from: "2026-07-15", to: "2026-12-20" };
  const central = {
    commissionId: "c",
    commissionSlug: "central",
    commissionName: "Comissão Central",
  };
  const legacy = {
    commissionSlug: "comissao-central",
    commission: "Comissão Central",
  };

  it("reúne a Central do cadastro, do histórico, dos subeventos e das ações em qualquer local", () => {
    const events: CronogramaEvent[] = [
      {
        ...base,
        id: "1",
        date: range.from,
        endDate: null,
        commissionsRel: [central],
      },
      { ...base, id: "2", commissionsRel: [...base.commissionsRel!, central] },
      {
        ...base,
        id: "3",
        locationCode: null,
        location: "Sede FENASOJA",
        subevents: [
          { title: "Reunião", ...legacy },
          { title: "Visita", ...legacy },
        ],
      },
      {
        ...base,
        id: "4",
        locationCode: null,
        location: "",
        commissionsRel: [],
        ...legacy,
      },
      {
        ...base,
        id: "5",
        date: range.to,
        endDate: null,
        subevents: [
          {
            title: "Oficina",
            actions: [
              { title: "Abertura", commissionSlug: "comissao-central" },
            ],
          },
        ],
      },
      {
        ...base,
        id: "6",
        commissionsRel: [],
        commission: "Comissão Central Norte",
      },
      {
        ...base,
        id: "7",
        date: "2026-12-21",
        endDate: null,
        commissionsRel: [central],
      },
      { ...base, id: "8", status: "planned", commissionsRel: [central] },
      {
        ...base,
        id: "9",
        subevents: [{ title: "Cancelado", status: "cancelled", ...legacy }],
      },
    ];
    for (const source of [events, [...events].reverse()]) {
      const all = select(source, range);
      expect(all.ids).toEqual(["1", "2", "3", "4", "6", "9", "5"]);
      const options = all.index.commissions.filter(
        (c) => c.label === "Comissão Central",
      );
      expect(options.map((c) => c.key)).toEqual(["id:c"]);
      const filters = { ...range, commission: options[0].key };
      const selected = select(source, filters);
      expect(selected.ids).toEqual(["1", "2", "3", "4", "5"]);
      expect(selected.doc.events).toHaveLength(5);
      expect(selected.doc.summary).toContainEqual([
        "Comissão",
        "Comissão Central",
      ]);
      expect(selected.doc.summary).toContainEqual(["Local", "Todos os locais"]);
      expect(selected.doc.events[2].fields).toContainEqual([
        "Subevento",
        "Visita",
      ]);
      expect(
        select(source, { ...filters, location: "code:casa_fenasoja" }).ids,
      ).toEqual(["1", "2", "5"]);
      expect(select(source, { ...filters, location: "none" }).ids).toEqual([
        "4",
      ]);
    }
  });

  it("liga o slug histórico da Logística ao oficial e mantém as demais comissões", () => {
    const current = {
      ...base,
      commissionsRel: [
        {
          commissionId: "l",
          commissionSlug: "logistica-hotelaria-e-turismo",
          commissionName: "Logística, Hotelaria e Turismo",
        },
        central,
      ],
    };
    const old = {
      ...base,
      id: "b",
      commissionsRel: [],
      linkedCommissions: [{ slug: "logistica", name: "Logística" }],
    };
    const result = select([old, current], { commission: "id:l" });
    expect(result.index.commissions).toHaveLength(2);
    expect(result.ids).toEqual(["a", "b"]);
    expect(result.doc.events[0].fields).toContainEqual([
      "Comissões",
      "Logística, Hotelaria e Turismo · Comissão Central",
    ]);
  });

  it("oferece uma união por nome completo sem confundir os identificadores individuais", () => {
    const events = ["Equipe Ágil", " EQUIPE  AGIL ", "Equipe Ágil Sul"].map(
      (commissionName, i) => ({
        ...base,
        id: String(i),
        commissionsRel: [{ commissionId: String(i), commissionName }],
      }),
    );
    const { index } = select(events);
    expect(index.commissions).toHaveLength(2);
    expect(
      select(events, { commission: index.commissions[0].key }).ids,
    ).toEqual(["0", "1"]);
    expect(select(events, { commission: "id:1" }).ids).toEqual(["1"]);
  });

  it("respeita o código da sala quando o texto cita a Casa e mantém a sede separada", () => {
    const events = [
      {
        ...base,
        locationCode: "sala_voluntarios",
        location: "Casa da FENASOJA",
      },
      { ...base, id: "b", locationCode: null, location: "SEDE FENASOJA" },
      { ...base, id: "c", locationCode: null, location: "CASA FENASOJQ" },
    ];
    expect(select(events, { location: "code:casa_fenasoja" }).ids).toEqual([
      "c",
    ]);
    expect(select(events, { location: "code:sala_voluntarios" }).ids).toEqual([
      "a",
    ]);
    expect(select(events).index.locations).toHaveLength(3);
  });

  it("mantém os nomes da lista longa separados, sem contatos nem dados privados", () => {
    const names = ["Íris Mendes", "Luísa de Sá", "João", "João", "Céu D’Ávila"];
    const result = select([
      {
        ...base,
        responsiblesRel: [
          { userId: "owner", name: "Ana", isPrimary: true },
          ...names.map((name, i) => ({
            userId: String(i),
            name: name + " <privado@example.test>",
          })),
        ],
      },
    ]);
    expect(result.doc.events[0].fields).toContainEqual(["Convidados", names]);
    expect(result.doc.events[0].month).toBe("novembro de 2026");
    expect(JSON.stringify(result.doc)).not.toContain("privado");
  });

  it.each([
    ["CASA FENASOJA", "casa_fenasoja", "Casa da Fenasoja", "CASA FENASOJQ"],
    [
      "SALA DOS VOLUNTÁRIOS",
      "sala_voluntarios",
      "SALA DOS VOLUNTÁRIOS NA CASA FENASOJA",
      "sala voluntarios",
    ],
    [
      "CENTRO CÍVICO",
      null,
      "Centro Civico Cultural",
      "CENTRO CÍVICO CULTURAL ANTÔNIO CARLOS BORGES",
    ],
    ["AUDITÓRIO UNIJUÍ", null, "AUDITÓRIO DA UNIJUI", "Auditório  Unijuí"],
    ["PREFEITURA MUNICIPAL", null, "Prefeitura", "PREFEITURA MUNICIPAL"],
    [
      "ON-LINE VIA GOOGLE MEET",
      null,
      "ON-LINE GOOGLE MEET",
      "Online via Google Meet",
    ],
    ["GH BRANDTECH", null, "Sede da GH Brand Tech", "Sede GH Brandtech"],
    [
      "CENTRO DE EVENTOS FENASOJA",
      "centro_eventos_fenasoja",
      "Centro de Eventos da FENASOJA",
      "Centro de Eventos FENASOJA",
    ],
    [
      "AUDITÓRIO-CENTRO ADMINISTRATIVO",
      "auditorio_centro_administrativo",
      "Auditório do Centro Administrativo",
      "AUDITORIO CENTRO ADMINISTRATIVO",
    ],
  ])(
    "agrupa %s sem alterar a ficha ou incluir locais parecidos",
    (label, code, first, second) => {
      const events = [label, first, second, label + " Sul"].map(
        (location, i) => ({
          ...base,
          id: String(i),
          location,
          locationCode: i === 0 ? code : null,
        }),
      );
      const all = select(events, range);
      expect(all.index.locations).toHaveLength(2);
      const location = all.index.locations.find((o) => o.label === label)!.key;
      if (code) expect(location).toBe("code:" + code);
      const result = select(events, { ...range, location });
      expect(result.ids).toEqual(["0", "1", "2"]);
      expect(result.doc.summary).toContainEqual(["Local", label]);
      expect(result.doc.events[1].fields).toContainEqual(["Local", first]);
    },
  );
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
