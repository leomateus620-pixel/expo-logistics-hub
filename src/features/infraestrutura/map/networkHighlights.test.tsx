import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NetworkSwitches } from "./Controls";
import {
  entryLayers,
  networkLayers,
  networkState,
  withNetwork,
  type Layer,
} from "./model";

describe("Destaques de rede na mesma cena", () => {
  it("permite combinar e recolher as duas redes preservando seleções independentes", () => {
    function Toolbar() {
      const [enabled, save] = useState<Layer[]>([
        "works",
        "wells",
        "secondary",
      ]);
      return (
        <>
          <NetworkSwitches
            enabled={enabled}
            toggle={(k) =>
              save((layers) =>
                withNetwork(layers, k, networkState(layers, k) !== true),
              )
            }
          />
          <output>{enabled.join(" ")}</output>
        </>
      );
    }
    render(<Toolbar />);
    const toolbar = within(
      screen.getByRole("group", { name: "Redes no parque" }),
    );
    const electric = toolbar.getByRole("button", { name: "Rede elétrica" });
    const water = toolbar.getByRole("button", { name: "Rede hidráulica" });
    expect(water).toHaveAttribute("aria-pressed", "mixed");
    fireEvent.click(electric);
    fireEvent.click(water);
    expect(electric).toHaveAttribute("aria-pressed", "true");
    expect(water).toHaveAttribute("aria-pressed", "true");
    for (const k of [...networkLayers.electric, ...networkLayers.hydraulic]) {
      expect(screen.getByRole("status")).toHaveTextContent(k);
    }
    fireEvent.click(electric);
    expect(water).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(water);
    expect(screen.getByRole("status").textContent).toBe("works secondary");
  });
  it("abre o panorama completo pelo card inclusive em links antigos e com preferências vazias", () => {
    expect(entryLayers([], { origem: "energia" })).toEqual(
      networkLayers.electric,
    );
    expect(entryLayers([], { origem: "energia", camada: "power" })).toEqual(
      networkLayers.electric,
    );
    expect(entryLayers([], { origem: "hidraulica", camada: "water" })).toEqual(
      networkLayers.hydraulic,
    );
    expect(entryLayers(["food"], { origem: "hidraulica" })).toContain("food");
    expect(
      entryLayers([], { origem: "hidraulica", camada: "secondary" }),
    ).toEqual(["secondary"]);
    expect(
      entryLayers([], {
        origem: "energia",
        tipo: "planta",
        camada: "transformers",
      }),
    ).toEqual(["transformers"]);
  });
});
