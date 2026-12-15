import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type ReactNode } from "react";
import { useUnitDocuments } from "@/hooks/useUnitDocuments";
import { EventDetail } from "@/features/commission-agenda/components/EventDetail";
import { recognizeLoginReturn } from "@/features/portal-auth/loginReturn";

const db = vi.hoisted(() => ({
  upload: vi.fn(),
  insert: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "owner" } }),
}));
vi.mock("@/hooks/useCurrentOrg", () => ({
  useCurrentOrg: () => ({ orgId: "org" }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: () => ({ upload: db.upload, remove: db.remove }) },
    from: (table: string) => {
      const list = {
        eq: () => list,
        in: () => list,
        order: async () => ({ data: [], error: null }),
      };
      return {
        select: () => list,
        insert: (row: unknown) => db.insert(table, row),
      };
    },
  },
}));
const file = new File(["pauta"], "Pauta.pdf", { type: "application/pdf" });
const clients: QueryClient[] = [];
function renderDocs() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(
    function useTestDocuments() {
      return useUnitDocuments("unit", {
        eventTitles: { first: "Reunião", second: "Reunião" },
      });
    },
    { wrapper },
  ).result;
}
beforeEach(() => {
  db.upload.mockResolvedValue({ error: null });
  db.insert.mockResolvedValue({ error: null });
  db.remove.mockResolvedValue({ error: null });
});
afterEach(() => {
  clients.splice(0).forEach((c) => c.clear());
  vi.clearAllMocks();
});
it("links uploads to the selected event even when titles match", async () => {
  const r = renderDocs();
  await act(async () => {
    await r.current.upload({ file, eventId: "second" });
  });
  expect(db.upload).toHaveBeenCalledWith(
    expect.stringMatching(/^org\/second\//),
    file,
    expect.anything(),
  );
  expect(db.insert).toHaveBeenCalledWith(
    "cronograma_evento_anexos",
    expect.objectContaining({
      event_id: "second",
      org_id: "org",
      file_name: "Pauta.pdf",
    }),
  );
  expect(db.insert.mock.calls[0][1]).not.toHaveProperty("commission_id");
});
it("preserves general documents and rejects an event outside the current list", async () => {
  const r = renderDocs();
  await act(async () => {
    await expect(r.current.upload({ file, eventId: "stale" })).rejects.toThrow(
      "indisponível",
    );
  });
  expect(db.upload).not.toHaveBeenCalled();
  await act(async () => {
    await r.current.upload({ file });
  });
  expect(db.insert).toHaveBeenCalledWith(
    "cronograma_unidade_anexos",
    expect.objectContaining({ commission_id: "unit" }),
  );
  expect(db.insert.mock.calls[0][1]).not.toHaveProperty("event_id");
});
it("uses the private object path for cleanup if the link is rejected", async () => {
  const r = renderDocs();
  db.insert.mockResolvedValueOnce({ error: new Error("denied") });
  await act(async () => {
    await expect(r.current.upload({ file, eventId: "first" })).rejects.toThrow(
      "denied",
    );
  });
  expect(db.remove).toHaveBeenCalledWith([db.upload.mock.calls[0][0]]);
});
it("keeps the selected event in view and passes it to Adicionar", () => {
  const event = {
    id: "second",
    title: "Reunião",
    status: "confirmed" as const,
    date: "2026-12-17",
  };
  const add = vi.fn();
  render(<EventDetail event={event} onAddDocument={add} />);
  fireEvent.click(screen.getByRole("button", { name: "Documentos" }));
  const section = screen.getByRole("region", { name: /Documentos do evento/i });
  expect(section).toHaveFocus();
  fireEvent.click(within(section).getByRole("button", { name: "Adicionar" }));
  expect(add).toHaveBeenCalledWith(event);
});
it("keeps the logistics documents route through login", () => {
  expect(recognizeLoginReturn("/comissoes/logistica/documentos")).toBe(
    "/comissoes/logistica/documentos",
  );
});
