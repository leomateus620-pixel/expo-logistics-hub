import { describe, expect, it } from "vitest";
import { composeLetter, letterDate } from "./letterModel";
import type { Template } from "./Templates";

const source = {
  number: "001/A",
  request: "Sinalizar",
  body: "Encaminhamento em ensaio",
  agency: "Órgão",
  recipient: "Setor",
  place: "Acesso leste",
  signatory: "Responsável de ensaio",
};
const model = (body: string): Template => ({
  id: "ensaios",
  created_at: "2026-12-01",
  version: 2,
  kind: "letter",
  title: "Versão de teste",
  body,
});

describe("Composição das versões do ofício", () => {
  it("expande as variáveis com espaços e mantém números oficiais como texto", () => {
    const letter = composeLetter({
      ...source,
      template: model(
        "{{ numero }}\n{{ solicitacao }} · {{ local }}\n{{ texto }}",
      ),
    });
    expect(letter.heading).toBe("Ofício nº 001/A");
    expect(letter.body).toBe(
      "001/A\nSinalizar · Acesso leste\nEncaminhamento em ensaio",
    );
    expect(letter.request).toBe("");
    expect(letter.place).toBe("");
    expect(letter.to).toEqual(["Órgão", "Setor"]);
  });
  it("preserva o texto quando o modelo traz só o cabeçalho", () => {
    const letter = composeLetter({
      ...source,
      template: model("Cabeçalho de {{orgao}}"),
    });
    expect(letter.body).toBe("Cabeçalho de Órgão\n\nEncaminhamento em ensaio");
    expect(letter.request).toBe(source.request);
    expect(letter.place).toBe(source.place);
  });
  it("não inventa número ou destinatário nem interpola o conteúdo digitado", () => {
    const letter = composeLetter({
      body: "{{orgao}} $1",
      template: model("{{texto}}"),
    });
    expect(letter.heading).toBe("Ofício");
    expect(letter.to).toEqual([]);
    expect(letter.body).toBe("{{orgao}} $1");
  });
});

describe("Data e variáveis da correspondência", () => {
  it("mantém a data civil do ofício e o dia primeiro em ordinal", () => {
    expect(letterDate("2028-01-01")).toBe("1º de janeiro de 2028.");
    expect(letterDate("2028-02-29")).toBe("29 de fevereiro de 2028.");
    expect(letterDate()).toBe("");
  });
  it("expande só o modelo e não duplica prazo, solicitação e local no rodapé", () => {
    const letter = composeLetter({
      ...source,
      number: "0007-a/SÉRIE",
      city: "Santa Rosa",
      date: "2028-01-01",
      deadline: "2028-01-12",
      template: model("{{numero}} · {{solicitacao}} · {{local}} · {{prazo}}"),
    });
    expect(letter.date).toBe("Santa Rosa, 1º de janeiro de 2028.");
    expect(letter.body).toContain(
      "0007-a/SÉRIE · Sinalizar · Acesso leste · 12/01/2028",
    );
    expect([letter.deadline, letter.place, letter.request]).toEqual([
      "",
      "",
      "",
    ]);
  });
});
