import { describe, expect, it } from "vitest";
import { isCurrent, shiftProgress } from "./shift";

const shift = {
  starts_at: "2028-10-01T23:00:00-03:00",
  ends_at: "2028-10-02T07:00:00-03:00",
};
describe("Turno calculado pelo relógio do servidor", () => {
  it("inclui a abertura e exclui o fim mesmo na mudança de dia", () => {
    expect(isCurrent(shift, "2028-10-02T01:59:59Z")).toBe(false);
    expect(isCurrent(shift, shift.starts_at)).toBe(true);
    expect(isCurrent(shift, "2028-10-02T09:59:59Z")).toBe(true);
    expect(isCurrent(shift, shift.ends_at)).toBe(false);
  });
  it("restringe a faixa de tempo e mostra a parcela decorrida", () => {
    expect(shiftProgress(shift, "2028-10-01T22:59:00-03:00")).toBe(0);
    expect(shiftProgress(shift, "2028-10-02T03:00:00-03:00")).toBe(50);
    expect(shiftProgress(shift, "2028-10-02T07:01:00-03:00")).toBe(100);
  });
});
