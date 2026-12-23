import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Lines } from "./rows";

afterEach(cleanup);

describe("Edição de linhas pelo teclado", () => {
  function setup() {
    const onChange = vi.fn();
    render(
      <Lines
        prefix="item"
        add="Adicionar equipamento"
        legend="Equipamento"
        duplicate
        max={3}
        initial={[{ name: "Chapa" }]}
        onChange={onChange}
      >
        {(name, values) => (
          <>
            <input type="hidden" name={name("id")} />
            <input disabled aria-label="Referência" />
            <input
              name={name("name")}
              aria-label="Nome"
              defaultValue={String(values.name ?? "")}
            />
          </>
        )}
      </Lines>,
    );
    return onChange;
  }
  const add = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Adicionar equipamento" }),
    );
  const row = (n: number) =>
    within(screen.getByRole("group", { name: "Equipamento " + n }));
  const remove = (n: number) =>
    fireEvent.click(row(n).getByRole("button", { name: "Remover" }));
  const name = (n: number) =>
    row(n).getByRole<HTMLInputElement>("textbox", { name: "Nome" });
  it("leva o foco diretamente ao campo editável da cópia e preserva o original", () => {
    const change = setup();
    fireEvent.click(row(1).getByRole("button", { name: "Duplicar linha" }));
    expect(document.activeElement).toBe(name(2));
    expect(name(2).value).toBe("Chapa");
    fireEvent.change(name(2), { target: { value: "Forno" } });
    expect(change).toHaveBeenLastCalledWith([
      { name: "Chapa" },
      { name: "Forno" },
    ]);
    expect(document.activeElement).toBe(name(2));
    expect(name(1).value).toBe("Chapa");
  });
  it("prioriza a linha seguinte ao remover, ou a anterior se era a última", () => {
    setup();
    add();
    expect(document.activeElement).toBe(name(2));
    add();
    const third = name(3);
    expect(document.activeElement).toBe(third);
    remove(2);
    expect(document.activeElement).toBe(third);
    remove(2);
    expect(document.activeElement).toBe(name(1));
  });
});
