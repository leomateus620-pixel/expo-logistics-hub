import { describe, expect, it } from "vitest";
import { fromLabel, labelPath } from "./model";

const origin = "https://homologacao.example.invalid";
const id = "00000000-0000-4000-8000-000000000011";
const path = labelPath("ativo", id, 2028);

describe("Etiquetas de almoxarifado", () => {
  it.each(["ativo", "material", "endereco"] as const)(
    "reconstrói só o destino autenticado de %s",
    (type) => {
      const desired = labelPath(type, id, 2028);
      expect(fromLabel(origin + desired, origin)).toBe(desired);
      const sorted = new URL(desired, origin);
      sorted.searchParams.sort();
      expect(fromLabel(sorted.href, origin)).toBe(desired);
      expect(desired).not.toContain(" ");
      expect(desired).toContain("edicao=2028");
    },
  );
  it.each([
    "https://outra.example.invalid" + path,
    "https://user@homologacao.example.invalid" + path,
    path.replace(id, "codigo-do-item"),
    path.replace("edicao=2028", "edicao=28"),
    path.replace("assets", "depots"),
    path + "&id=" + id,
    path + "&destino=outro",
    path + "#outra-rota",
    "https://homologacao.example.invalid/portal",
    "javascript:void(0)",
  ])("ignora etiquetas ambíguas ou externas (%#)", (source) =>
    expect(fromLabel(source, origin)).toBeUndefined(),
  );
});
