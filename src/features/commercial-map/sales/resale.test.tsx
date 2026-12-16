import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { CommercialLot } from "../types";
import type { LotPricing2028 } from "../utils/lotPricing2028";
import { describeLotActivity } from "../utils/saleActivity";
import { SpaceContracts } from "../components/panels/SpaceContracts";
import { buildEligibleLotIds, fetchSaleEligibility } from "./salesEligibility";
import { dispatchSalesModuleClick } from "./salesInteraction";
import { useSalesStore } from "./useSalesSelection";
import { summarizeCart } from "./salesPricing";

const { history, toast, order, range } = vi.hoisted(() => ({
  history: vi.fn(),
  toast: vi.fn(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn(),
}));
vi.mock("@/hooks/use-toast", () => ({ toast }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order,
      range,
    }),
  },
}));
vi.mock("../hooks/useCommercialMap", () => ({
  useLotContractHistory: history,
}));
vi.mock("../components/commercial/LotWorkflowDialog", () => ({
  LotWorkflowDialog: ({
    contractTarget,
  }: {
    contractTarget: { saleId: string; document?: { contractId: string } };
  }) => (
    <div role="dialog">
      {contractTarget.saleId} {contractTarget.document?.contractId}
    </div>
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useSalesStore.setState(useSalesStore.getInitialState());
});

it("paginates deterministically and selects the four modules in both stages after release", async () => {
  const ids = ["48", "49", "50", "51"];
  const rows = [...Array.from({ length: 998 }, (_, i) => "a" + i), ...ids].map(
    (lot_id) => ({ lot_id, is_sellable: true }),
  );
  range
    .mockResolvedValueOnce({ data: rows.slice(0, 1000) })
    .mockResolvedValueOnce({ data: rows.slice(1000) });
  const eligible = buildEligibleLotIds(await fetchSaleEligibility("P1"));
  expect(order).toHaveBeenCalledWith("lot_id", { ascending: true });
  expect(range).toHaveBeenLastCalledWith(1000, 1999);
  const store = useSalesStore.getState();
  store.openSalesMode();
  store.setEligibleLotIds(
    new Set(["49", "50"]),
    new Map([["48", "CONTRATO_ATIVO"]]),
    false,
  );
  const click = (lotId: string) =>
    dispatchSalesModuleClick({
      lotId,
      publicIdentifier: lotId,
      number: lotId,
      status: "AVAILABLE",
    });
  click("48");
  expect(toast).toHaveBeenCalledWith(
    expect.objectContaining({
      description: expect.stringContaining("contrato vigente"),
    }),
  );
  expect(useSalesStore.getState().selection).toHaveLength(0);
  store.setEligibleLotIds(eligible, new Map(), false);
  ids.forEach(click);
  const entries = useSalesStore.getState().selection;
  expect(entries.map((entry) => entry.lotId)).toEqual(ids);
  const prices = new Map(
    ids.map((id) => [
      id,
      {
        officialAreaSqm: 3,
        renovacaoPricePerSqm: 665,
        segundaPricePerSqm: 732,
        renovacaoTotal: 1995,
        segundaTotal: 2196,
        resolutionStatus: "OK",
      } as LotPricing2028,
    ]),
  );
  expect(summarizeCart(entries, prices, "RENOVACAO")).toMatchObject({
    ready: true,
    areaTotal: 12,
    valueTotal: 7980,
  });
  expect(summarizeCart(entries, prices, "SEGUNDA_ETAPA")).toMatchObject({
    ready: true,
    valueTotal: 8784,
  });
  click("51");
  dispatchSalesModuleClick({
    lotId: "51",
    publicIdentifier: "51",
    status: "SOLD",
  });
  expect(useSalesStore.getState().selection).toHaveLength(3);
});

it("keeps old files read-only and targets only the current sale when replacing", () => {
  const version = {
    id: "file",
    originalName: "Anterior.pdf",
    version: 1,
    uploadedAt: "2026-10-19",
  };
  const doc = {
    scope: "LOT",
    contractId: "old",
    isCurrent: false,
    activeVersion: 1,
    versions: [version],
  };
  const data = {
    documentsAccessible: true,
    saleId: null,
    contracts: [doc],
    canUpload: false,
    orderId: null,
  };
  history.mockReturnValue({ data });
  const lot = { id: "48", status: "AVAILABLE" } as CommercialLot;
  const { rerender } = render(
    <SpaceContracts lot={lot} location="P1" pavilion />,
  );
  fireEvent.click(screen.getByText(/Histórico de contratos/));
  expect(screen.getByText(/Somente leitura/)).toBeVisible();
  expect(screen.queryByText(/Anexar contrato|Substituir contrato/)).toBeNull();
  const sold = { ...lot, status: "SOLD" as const };
  history.mockReturnValue({
    data: { ...data, saleId: "newSale", canUpload: true },
  });
  rerender(<SpaceContracts lot={sold} location="P1" />);
  expect(screen.getByText("Anexar contrato individual")).toBeEnabled();
  history.mockReturnValue({
    data: {
      ...data,
      saleId: "newSale",
      canUpload: true,
      contracts: [
        doc,
        {
          ...doc,
          isCurrent: true,
          contractId: "newDoc",
          versions: [{ ...version, id: "new", originalName: "Novo.pdf" }],
        },
      ],
    },
  });
  rerender(<SpaceContracts lot={sold} location="P1" />);
  fireEvent.click(screen.getByText("Substituir contrato"));
  expect(
    within(screen.getByRole("dialog")).getByText("newSale newDoc"),
  ).toBeVisible();
  history.mockReturnValue({ data: { ...data, documentsAccessible: false } });
  rerender(<SpaceContracts lot={sold} location="P1" />);
  expect(screen.queryByText(/Anterior.pdf|Novo.pdf/)).toBeNull();
});

it("distinguishes cancelled signed sales and archived documents", () => {
  expect(
    describeLotActivity({
      action: "LOT_SALE_CANCELLED",
      beforeState: { status: "SOLD" },
      afterState: {},
    }).title,
  ).toBe("Venda confirmada cancelada");
  expect(
    describeLotActivity({
      action: "CONTRACT_METADATA_UPDATED",
      beforeState: {},
      afterState: { is_active: false },
    }).title,
  ).toBe("Contrato arquivado");
});
