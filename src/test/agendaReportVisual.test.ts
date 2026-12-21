import { describe, expect, it } from "vitest";
import type { CronogramaEvent } from "@/components/cronograma-eventos/types";
import {
  indexAgendaReport,
  selectAgendaReport,
  emptyReportFilters,
  reportFilename,
  type ReportFilters,
} from "@/components/cronograma-eventos/dashboard/agendaReport";
import { visualReport } from "@/components/cronograma-eventos/dashboard/agendaReportVisual";
import { reportPeriods } from "@/components/cronograma-eventos/dashboard/agendaReportPeriods";

const meeting: CronogramaEvent = {
  id: "private-id",
  title: "Título confidencial",
  owner: "Pessoa particular",
  summary: "nota privada",
  date: "2026-12-01",
  year: 2026,
  priority: "medium",
  category: "logistica",
  status: "completed",
  kind: "meeting",
  startTime: "10:00",
  endTime: "11:30",
  location: "Casa da FENASOJA",
  commissionsRel: [
    {
      commissionId: "central-id",
      commissionSlug: "central",
      commissionName: "Comissão Central",
    },
  ],
};

function build(
  events: CronogramaEvent[],
  changes: Partial<ReportFilters> = {},
) {
  const index = indexAgendaReport(events);
  const filters = { ...emptyReportFilters, ...changes };
  const { rows } = selectAgendaReport(index, filters);
  return visualReport(index, rows, filters);
}

describe("Resumo visual da Agenda FENASOJA", () => {
  const crossing = {
    ...meeting,
    id: "a",
    date: "2026-11-30",
    startTime: "23:00",
    endDate: "2026-12-01",
    endTime: "01:00",
  };
  const early = { ...meeting, id: "b", startTime: "00:30", endTime: "02:00" };
  it("prevê o resultado real de cada atalho, inclusive quando um encontro atravessa o mês", () => {
    const index = indexAgendaReport([
      crossing,
      early,
      meeting,
      { ...meeting, id: "no-date", date: null },
    ]);
    const initial = {
      ...emptyReportFilters,
      from: "2026-11-15",
      to: "2026-12-20",
    };
    const shortcuts = reportPeriods(index.rows, initial);
    expect(shortcuts?.bars).toEqual([
      { from: "2026-11-15", to: "2026-11-30", label: "Nov", count: 1 },
      { from: "2026-12-01", to: "2026-12-20", label: "Dez", count: 3 },
    ]);
    for (const bar of shortcuts!.bars) {
      const { rows } = selectAgendaReport(index, { ...initial, ...bar });
      expect(rows).toHaveLength(bar.count);
    }
    expect(
      reportPeriods(index.rows, { from: "2026-12-01", to: "2026-12-01" }),
    ).toBeNull();
  });
  it("soma minutos no recorte, une sobreposições e mantém os eventos sem duração", () => {
    const day = build(
      [
        crossing,
        early,
        meeting,
        { ...meeting, id: "d", endTime: undefined },
        { ...meeting, id: "e", endTime: "09:59" },
      ],
      { from: "2026-12-01", to: "2026-12-01" },
    );
    expect(day).toMatchObject({
      count: 5,
      timed: 3,
      minutes: 240,
      occupied: 210,
      average: 80,
      days: 1,
      peak: { date: "2026-12-01", count: 5 },
      timeline: { unit: "hour" },
    });
    expect(day.shifts).toEqual([1, 3, 0, 1, 0]);
    expect(day.weekdays).toEqual([0, 5, 0, 0, 0, 0, 0]);
    expect(day.timeline.bars.map((b) => b.count)).toEqual([
      1, 0, 0, 3, 0, 0, 0, 1,
    ]);
  });

  it("conta dias do evento inteiro, duração em várias datas e o pico real sem somar duas vezes ao gráfico", () => {
    const range = build([crossing, early, meeting]);
    expect(range).toMatchObject({
      count: 3,
      timed: 3,
      minutes: 300,
      occupied: 270,
      average: 100,
      days: 2,
      peak: { date: "2026-12-01", count: 3 },
    });
    expect(range.timeline.bars.map((b) => b.count)).toEqual([1, 2]);
    expect(build([crossing], { to: "2026-11-30" }).minutes).toBe(60);
    expect(build([crossing], { from: "2026-12-01" }).minutes).toBe(60);
    expect(build([{ ...crossing, endDate: "2026-12-03" }]).minutes).toBe(3000);
  });

  it("não atribui 24 horas a horários iguais e não inventa datas, minutos nem locais", () => {
    const unknown = build([
      {
        ...meeting,
        date: null,
        startTime: undefined,
        endTime: undefined,
        location: "",
        commissionsRel: [],
      },
    ]);
    expect(unknown).toMatchObject({
      count: 1,
      dated: 0,
      timed: 0,
      minutes: null,
      occupied: null,
      average: null,
      days: 0,
      peak: null,
      locations: [],
      commissions: [],
    });
    expect(unknown.timeline.bars).toEqual([]);
    expect(unknown.shifts).toEqual([0, 0, 0, 0, 1]);
    const invalid = build(
      ["10:00", "25:45", "09:00", "10:61", "10:AB"].map((endTime, i) => ({
        ...meeting,
        id: String(i),
        endTime,
      })),
    );
    expect(invalid.timed).toBe(0);
    expect(invalid.minutes).toBeNull();
  });

  it("usa a interseção consolidada da lista, inclui subeventos e não exporta dados pessoais", () => {
    const legacy = {
      ...meeting,
      id: "b",
      location: "CASA FENASOJQ",
      commission: "Recepção",
      commissionsRel: [],
      subevents: [
        { title: "Parte privada", commissionSlug: "comissao-central" },
        { title: "Parte 2", commission: "Comissão Central" },
      ],
    };
    const data = build(
      [
        meeting,
        meeting,
        legacy,
        { ...meeting, id: "c", location: "Casa FENASOJA Sul" },
        { ...meeting, id: "d", status: "cancelled" },
      ],
      {
        from: "2026-12-01",
        commission: "id:central-id",
        location: "code:casa_fenasoja",
      },
    );
    expect(data.count).toBe(2);
    expect(data.locations).toEqual([{ label: "CASA FENASOJA", count: 2 }]);
    expect(data.commissions).toEqual([
      { label: "Comissão Central", count: 2 },
      { label: "Recepção", count: 1 },
    ]);
    expect(data.joint).toBe(1);
    expect(data.summary).toContainEqual(["Comissão", "Comissão Central"]);
    expect(JSON.stringify(data)).not.toMatch(
      /privad|private|central-id|confidencial|Pessoa particular|Parte 2/,
    );
  });

  it("preserva lacunas entre meses, dias bissextos e intervalos de muitos anos em séries limitadas", () => {
    const series = build([meeting], {
      from: "2026-07-15",
      to: "2026-12-20",
    }).timeline;
    expect(series.unit).toBe("month");
    expect(series.bars.map((b) => b.count)).toEqual([0, 0, 0, 0, 0, 1]);
    expect(
      build([{ ...meeting, date: "2024-02-28", endDate: "2024-03-01" }]).days,
    ).toBe(3);
    const decades = build([
      meeting,
      { ...meeting, id: "c", date: "1990-01-01" },
    ]).timeline;
    expect(decades.bars.length).toBeLessThanOrEqual(14);
    expect(decades.bars.reduce((sum, b) => sum + b.count, 0)).toBe(2);
  });

  it("reconcilia 1.005 eventos simultâneos e mantém os nomes de arquivo distintos", () => {
    const data = build(
      Array.from({ length: 1005 }, (_, i) => ({ ...meeting, id: String(i) })),
    );
    expect(data).toMatchObject({
      count: 1005,
      timed: 1005,
      minutes: 90450,
      occupied: 90,
      average: 90,
      days: 1,
    });
    expect(reportFilename(emptyReportFilters, "visual")).toBe(
      "agenda-fenasoja-resumo-visual-todo-periodo.pdf",
    );
    expect(reportFilename(emptyReportFilters)).toBe(
      "agenda-fenasoja-realizados-todo-periodo.pdf",
    );
  });

  it("mede a participação mensal por evento, preserva empates e exclui convidados", () => {
    const ana = {
      personId: "ana-id",
      userId: "a-id",
      name: "Ana Lopes",
      isPrimary: true,
    };
    const co = { userId: "bia-id", name: "Bia Freire", role: "Corresponsável" };
    const guest = { userId: "guest", name: "Convidado privado" };
    const data = build([
      {
        ...meeting,
        id: "1",
        date: "2026-10-30",
        responsiblesRel: [ana, co, guest],
        subevents: [{ title: "Repetido", responsiblesRel: [ana] }],
      },
      {
        ...meeting,
        id: "2",
        date: "2026-10-31",
        responsiblesRel: [
          { userId: "a-id", name: "Ana Lopes", isPrimary: true },
        ],
      },
      { ...meeting, id: "3", date: "2026-10-31", responsiblesRel: [] },
      { ...meeting, id: "4", responsiblesRel: [ana, co] },
      {
        ...meeting,
        id: "5",
        date: null,
        responsiblesRel: [
          { personId: "homonimo", name: "Ana Lopes", isPrimary: true },
        ],
      },
    ]);
    expect(data.people.identified).toBe(4);
    expect(data.people.distinct).toBe(3);
    expect(data.people.top.map((p) => [p.name, p.count])).toEqual([
      ["Ana Lopes", 3],
      ["Bia Freire", 2],
      ["Ana Lopes", 1],
    ]);
    expect(data.people.months).toHaveLength(2);
    expect(data.people.months[0]).toMatchObject({
      month: "2026-10",
      events: 3,
      identified: 2,
      leaders: [{ name: "Ana Lopes", count: 2 }],
      tie: 1,
    });
    expect(data.people.months[1]).toMatchObject({
      month: "2026-12",
      events: 1,
      tie: 2,
    });
    expect(JSON.stringify(data)).not.toMatch(
      /guest|Convidado|ana-id|a-id|bia-id|homonimo/,
    );
  });

  it("não promove convidados, não mescla nomes livres e reconhece o responsável antigo vinculado", () => {
    const guest = { userId: "guest", name: "Contato", isPrimary: false };
    const old = { userId: "old", name: "Titular", isPrimary: false };
    const co = { userId: "co", name: "Apoio", role: "Corresponsável" };
    const data = build([
      { ...meeting, responsiblesRel: [guest] },
      { ...meeting, id: "2", owner: "Titular", responsiblesRel: [old] },
      { ...meeting, id: "3", owner: "Titular", responsiblesRel: [] },
      { ...meeting, id: "4", responsiblesRel: [co] },
    ]);
    expect(data.people.months[0]).toMatchObject({
      identified: 2,
      events: 4,
      tie: 2,
    });
    expect(data.people.top).toEqual([
      { name: "Apoio", primary: 0, count: 1 },
      { name: "Titular", primary: 1, count: 1 },
    ]);
    expect(JSON.stringify(data)).not.toContain("Contato");
  });
});

it("confere 225 combinações de filtros de julho de 2026 até 2028, com a mesma base dos dois formatos", () => {
  const dates = Array.from({ length: 30 }, (_, i) =>
    new Date(Date.UTC(2026, 6 + i, 15)).toISOString().slice(0, 10),
  );
  const events: CronogramaEvent[] = dates.flatMap((date, i) =>
    [0, 1, 2, 3].map((n) => ({
      ...meeting,
      id: "sample-" + i + "-" + n,
      date,
      year: +date.slice(0, 4),
      location: "Local " + ((n + i) % 4),
      commissionsRel: [{ commissionId: "C" + n, commissionName: "Área " + n }],
      responsiblesRel: [
        { userId: "U" + n, name: "Responsável " + n, isPrimary: true },
      ],
    })),
  );
  const ranges = [
    ["", ""],
    ["2026-07-15", ""],
    ["", "2026-12-31"],
    ["2027-01-01", "2027-12-31"],
    ["2027-12-15", "2028-01-15"],
    ["2028-02-15", "2028-02-15"],
    ["2028-02-29", "2028-03-01"],
    ["2028-01-01", "2028-12-31"],
    ["2028-06-15", ""],
  ];
  const index = indexAgendaReport(events);
  for (const [from, to] of ranges)
    for (const area of [-1, 0, 1, 2, 3])
      for (const place of [-1, 0, 1, 2, 3]) {
        const filters = {
          from,
          to,
          commission: area < 0 ? "" : "id:C" + area,
          location: place < 0 ? "" : "text:local " + place,
        };
        const expected = events.filter(
          (e) =>
            (!from || e.date! >= from) &&
            (!to || e.date! <= to) &&
            (area === -1 || e.commissionsRel![0].commissionId === "C" + area) &&
            (place === -1 || e.location === "Local " + place),
        );
        const { rows } = selectAgendaReport(index, filters);
        expect(rows.map((r) => r.event.id).sort()).toEqual(
          expected.map((e) => e.id).sort(),
        );
        if (!rows.length) continue;
        const result = visualReport(index, rows, filters);
        const days = new Set(expected.map((e) => e.date)).size;
        expect(result).toMatchObject({
          count: expected.length,
          minutes: 90 * expected.length,
          occupied: 90 * days,
          days,
        });
        expect(result.timeline.bars.reduce((sum, b) => sum + b.count, 0)).toBe(
          expected.length,
        );
        expect(result.people.months.reduce((sum, m) => sum + m.events, 0)).toBe(
          expected.length,
        );
      }
  const all = build(events);
  const periods = reportPeriods(index.rows, emptyReportFilters);
  expect(periods?.unit).toBe("semestre");
  expect(periods?.bars.map((bar) => bar.count)).toEqual([24, 24, 24, 24, 24]);
  expect(periods?.bars.at(-1)?.to).toBe("2028-12-31");
  expect(all.timeline.unit).toBe("quarter");
  expect(all.timeline.bars.map((b) => b.count)).toEqual(Array(10).fill(12));
  expect(all.people.months.at(-1)).toMatchObject({
    month: "2028-12",
    events: 4,
    tie: 4,
  });
  expect(
    build([...events, { ...meeting, id: "next", date: "2029-01-01" }]).count,
  ).toBe(121);
});
