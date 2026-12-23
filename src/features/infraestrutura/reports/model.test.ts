import { describe, expect, it } from "vitest";
import { period, type Scope } from "../domain";
import {
  canRead,
  detailKey,
  library,
  lineParams,
  ratio,
  route,
  visibleAreas,
  type Slice,
} from "./model";
import {
  paired,
  windows,
  comparableDates,
  type Choice,
  type Measure,
} from "./compare";
import { simulate, timeline } from "./series";

const scope: Scope = {
  id: "infra",
  edition: 2028,
  project_id: "p",
  intake: true,
  rights: ["view"],
};
const dates = period({ de: "2028-12-01", ate: "2028-12-02", setor: "Sul" });

describe("Recortes e privacidade do relatório", () => {
  it("mantém o setor e a hora civil na abertura do extrato e permite limpar o serviço", () => {
    const input = { ...dates, service: "energy" };
    expect(
      lineParams(input, { section: "visits", hour: "2028-12-01T23" }),
    ).toEqual({
      section: "visits",
      sector: "Sul",
      service: "energy",
      from: "2028-12-02T02:00:00.000Z",
      to: "2028-12-02T03:00:00.000Z",
    });
    expect(
      lineParams(input, { section: "visits", service: "" }).service,
    ).toBeUndefined();
    expect(lineParams(input, { section: "portfolio" }).service).toBeUndefined();
  });
  it("retorna à análise de origem sem aceitar categorias que o perfil não pode consultar", () => {
    const detail: Slice = { section: "pending", priority: 2 };
    expect(route(scope, { estado: detailKey("resumo", detail) })).toEqual({
      area: "resumo",
      detail,
    });
    expect(route(scope, { estado: "obras__finance__approved" })).toMatchObject({
      denied: true,
    });
    expect(visibleAreas(scope)).not.toContain("controle");
    expect(canRead(scope, "loans")).toBe(false);
    expect(canRead({ ...scope, rights: ["stock"] }, "meters")).toBe(true);
    const staff = {
      ...scope,
      rights: ["view", "office", "safety", "technical", "stock", "cost"],
    };
    for (const slice of library(staff)) {
      const estado = detailKey("atendimento", slice);
      expect(estado.length).toBeLessThanOrEqual(40);
      expect(route(staff, { estado }).detail).toEqual(slice);
    }
  });
  it("distingue a ausência de denominador de um resultado medido igual a zero", () => {
    expect(ratio(1, null)).toBe("Sem base");
    expect(ratio(0, 0)).toBe("Sem base");
    expect(ratio(0, 1)).toBe("0%");
  });
});

describe("Curva por hora e simulação de escala", () => {
  it("carrega a fila anterior nas horas silenciosas, respeitando o limite exclusivo", () => {
    const result = timeline(
      {
        initial_queue: 3,
        queue: 1,
        hours: [
          {
            hour: "2028-12-01T08:00:00",
            arrivals: 0,
            visits: 1,
            completions: 0,
            peak: 3,
            change: -2,
          },
          {
            hour: "2028-12-02T00:00:00",
            arrivals: 3,
            visits: 0,
            completions: 1,
            peak: 4,
            change: 0,
          },
        ],
      },
      dates,
      "2028-12-03T20:00:00Z",
    );
    expect(result.until).toBe("2028-12-02T23");
    const [a, b, c] = result.window("2028-12-01", 3);
    expect(a[0]).toMatchObject({ start: 3, end: 3, peak: 3, visits: 0 });
    expect(a[8]).toMatchObject({ start: 3, end: 1, peak: 3, visits: 1 });
    expect(a[23]).toMatchObject({ start: 1, end: 1 });
    expect(b[0]).toMatchObject({ peak: 4, arrivals: 3 });
    expect(result.window("2028-12-02", 1)[0]).toEqual(b);
    expect(c.every((x) => x === null)).toBe(true);
  });
  it("arredonda a capacidade por equipe para baixo e não inventa uma escala ausente", () => {
    const plan = {
      demand: "30",
      minutes: "15",
      length: "4",
      utilization: "75",
      crews: "",
    };
    expect(simulate(plan)).toEqual({
      needed: 3,
      capacity: 12,
      more: undefined,
    });
    expect(simulate({ ...plan, crews: "1" })?.more).toBe(2);
    expect(simulate({ ...plan, minutes: "181" })).toEqual({ capacity: 0 });
    expect(simulate({ ...plan, utilization: "0" })).toBeUndefined();
    expect(simulate({ ...plan, crews: "-1" })).toBeUndefined();
  });
});

describe("Comparações entre edições", () => {
  const choice: Choice = {
    mode: "relative",
    left: "2028-12-01",
    right: "2026-12-02",
    start: "-2",
    end: "0",
    from: "",
    to: "",
  };
  it("D−2 a D0 cobre exatamente três dias civis em ambas as edições", () => {
    const comparison = windows(choice, dates)!;
    expect(comparison.a).toEqual(
      period({ de: "2028-11-29", ate: "2028-12-01", setor: "Sul" }),
    );
    expect(comparison.b).toEqual(
      period({ de: "2026-11-30", ate: "2026-12-02", setor: "Sul" }),
    );
    expect(comparableDates(comparison)).toBe(true);
    expect(windows({ ...choice, start: "1" }, dates)).toBeUndefined();
    const civil = windows(
      { ...choice, mode: "civil", from: "2026-11-30", to: "2026-12-02" },
      dates,
    )!;
    expect(comparableDates(civil)).toBe(false);
  });
  it("mantém fontes incompletas e unidades distintas sem imputar zero", () => {
    const metric = (unit: string, value: number | null): Measure => ({
      unit,
      value,
      key: "consumed/" + unit,
      name: "Consumo definitivo",
    });
    const result = paired(
      [metric("m", 10), metric("un", null)],
      [metric("m", 4.6), metric("un", 15), metric("kg", 1)],
    );
    expect(result.map((x) => x.diff)).toEqual([5.4, null, null]);
  });
});
