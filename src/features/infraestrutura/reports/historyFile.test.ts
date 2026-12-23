import { describe, expect, it } from "vitest";
import { parseHistory } from "./historyFile";

const header = "reference;label;value;date";
const model = {
  columns: header
    .split(";")
    .map((key) => ({ key, label: key, required: false, description: "" })),
  max_rows: 2,
};

describe("Conferência local da planilha histórica", () => {
  it("mantém casas decimais, código, aspas e células multilinha para a conferência no banco", () => {
    const rows = parseHistory(
      "\uFEFF" +
        header +
        '\r\n001;"Cabo; ""campo""\r\nLeste";1,050;2026-10-01\r\n002;Pintura;0;\r\n',
      model,
    );
    expect(rows).toEqual([
      {
        reference: "001",
        label: 'Cabo; "campo"\nLeste',
        value: "1,050",
        date: "2026-10-01",
      },
      { reference: "002", label: "Pintura", value: "0" },
    ]);
  });
  it("não transforma valores ausentes ou inválidos em totais", () => {
    const [unknown, invalid] = parseHistory(
      header + "\na;Cuba;;\nb;Bomba;1,2,3;",
      model,
    );
    expect(unknown).not.toHaveProperty("value");
    expect(invalid.value).toBe("1,2,3");
  });
  it.each([
    ["reference,label,value,date\n01,02,03,04", /cabeçalho/],
    [header, /apenas o cabeçalho/],
    [header + "\n01;\0;;", /UTF-8/],
    [header + "\na;A;1;\nb;B;2;\nc;C;3;", /até 2 linhas/],
    [header + '\na;"sem fechamento;1;', /Linha 2/],
    [header + '\na;"rótulo"x;1;', /Linha 2/],
    [header + "\na;A;1;\nb;B", /Linha 3/],
  ] as const)("identifica o erro estrutural da planilha (%#)", (text, error) =>
    expect(() => parseHistory(text, model)).toThrow(error),
  );
});
