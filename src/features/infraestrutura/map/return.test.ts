import { describe, expect, it } from "vitest";
import { address, base, mapPath } from "../domain";
import { mapOrigin, parkReturn } from "./return";
const id = "96dba131-8d0a-43b4-a811-928948309ebd";
const edicao = "2028";
describe("Retorno do parque", () => {
  it("retorna à rede elétrica para o conjunto fotográfico da Exporural", () => {
    expect(
      parkReturn({
        edicao,
        origem: "energia",
        tipo: "planta",
        fonte: "exporural-r34-transformer-assembly",
      }),
    ).toBe(address("energia", { edicao, estado: "net" }));
  });
  it("não interpreta o lote de alimentação como identificação do plano elétrico", () => {
    const url = parkReturn({
      origem: "energia",
      tipo: "ponto",
      estado: "food",
      id,
      edicao,
    });
    expect(url).toBe(address("energia", { estado: "food", edicao }));
  });
  it("retoma a declaração exata apesar da âncora pertencer à estrutura", () => {
    const previous = mapOrigin(base + "/energia/declaracoes/" + id, {
      estado: "food",
      edicao,
    });
    expect(
      parkReturn(
        {
          origem: "energia",
          tipo: "ponto",
          id: "21d7c2ff-1283-4442-974e-4ac885b22a71",
          edicao,
        },
        previous,
      ),
    ).toBe(address("energia/declaracoes/" + id, { edicao, estado: "food" }));
  });
  it("volta à obra e aos filtros que abriram a ficha", () => {
    const view = {
      edicao,
      estado: "running",
      setor: "Leste",
      modo: "permanent" as const,
    };
    const path = "obras/" + id;
    expect(
      parkReturn(
        { origem: "obras", tipo: "obra", id },
        mapOrigin(base + "/" + path, view),
      ),
    ).toBe(address(path, view));
  });
  it("respeita o menu de origem e ignora o caminho anterior se for outro", () => {
    expect(
      parkReturn(
        { origem: "hidraulica", tipo: "planta", fonte: "well-02" },
        mapOrigin(base + "/energia", {}),
      ),
    ).toBe(
      address("hidraulica", {
        tipo: "planta",
        fonte: "well-02",
        estado: "net",
      }),
    );
    expect(mapOrigin(base + "/" + mapPath, {})).toBeUndefined();
    expect(
      mapOrigin(base + "/obras/" + id, { origem: "mapa" }),
    ).toBeUndefined();
  });
});
