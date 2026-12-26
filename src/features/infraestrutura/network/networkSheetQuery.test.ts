import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { read } from "../api";
import { mainNetworkSheets, networkSheetOptions } from "./networkSheetQuery";

vi.mock("../api", async (original) => ({
  ...(await original<typeof import("../api")>()),
  read: vi.fn(),
}));

const scope = {
  user: "member",
  org: "fair",
  id: "edition",
  project_id: "park",
  rights: ["technical", "coord"],
};
const payload = (reference: string | null) => ({
  server_at: new Date().toISOString(),
  revision: 1,
  data: { reference, points: [], routes: [], frame: [], mounts: [] },
});
const api = vi.mocked(read);

describe("cache privado das plantas", () => {
  let client: QueryClient;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T09:00:00Z"));
    client = new QueryClient();
    api.mockReset().mockResolvedValue(payload("2026.4"));
  });
  afterEach(() => {
    client.clear();
    vi.useRealTimers();
  });
  it("aquece elétrica, hidráulica A0 e A2 uma vez, inclusive quando a abertura coincide", async () => {
    const options = mainNetworkSheets.map((sheet) =>
      networkSheetOptions(scope, "r1", sheet),
    );
    await Promise.all([
      ...options.map((o) => client.prefetchQuery(o)),
      client.fetchQuery(options[0]),
    ]);
    expect(api).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(29 * 60 * 1000);
    for (const q of options) {
      expect(q.meta?.persist).toBe(false);
      expect(q.gcTime).toBeGreaterThanOrEqual(30 * 60 * 1000);
      await client.fetchQuery(q);
    }
    expect(api).toHaveBeenCalledTimes(3);
    await client.invalidateQueries({
      queryKey: options[0].queryKey,
      exact: true,
    });
    await client.fetchQuery(options[0]);
    expect(api).toHaveBeenCalledTimes(4);
  });
  it("descarta a planta privada após trinta minutos sem observador", async () => {
    const q = networkSheetOptions(scope, "r1", mainNetworkSheets[0]);
    await client.prefetchQuery(q);
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(client.getQueryData(q.queryKey)).toBeUndefined();
    await client.fetchQuery(q);
    expect(api).toHaveBeenCalledTimes(2);
  });
  it("separa organização, usuário, projeto, edição, direitos, revisão da base e histórico", () => {
    const main = mainNetworkSheets[0];
    const normal = networkSheetOptions(scope, "r1", main).queryKey;
    for (const key of ["user", "org", "project_id", "id"] as const) {
      expect(
        networkSheetOptions({ ...scope, [key]: "different" }, "r1", main)
          .queryKey,
      ).not.toEqual(normal);
    }
    expect(
      networkSheetOptions(
        { ...scope, rights: ["coord", "technical"] },
        "r1",
        main,
      ).queryKey,
    ).toEqual(normal);
    expect(
      networkSheetOptions({ ...scope, rights: ["coord"] }, "r1", main).queryKey,
    ).not.toEqual(normal);
    expect(networkSheetOptions(scope, "r2", main).queryKey).not.toEqual(normal);
    expect(
      networkSheetOptions(scope, "r1", {
        network: "power",
        drawing: "A0",
        historical: true,
      }).queryKey,
    ).not.toEqual(normal);
  });
  it("volta a consultar uma planta que ainda aguardava a importação", async () => {
    const q = networkSheetOptions(scope, "r1", mainNetworkSheets[0]);
    api.mockResolvedValueOnce(payload(null));
    expect((await client.fetchQuery(q)).data.reference).toBeNull();
    expect((await client.fetchQuery(q)).data.reference).toBe("2026.4");
  });
});
