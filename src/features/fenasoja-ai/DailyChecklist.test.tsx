import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MemoryRouter } from "@/lib/app-router-testing";
import ChecklistPage from "@/pages/ChecklistPage";
import { destinationPath } from "./routes";

const write = vi.fn();
vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({
    tasks: [
      {
        id: "a",
        titulo: "Revisar a escala",
        status: "pendente",
        due_em: "2028-11-07T12:00:00Z",
      },
      { id: "b", titulo: "Separar os crachás", status: "concluida" },
    ],
    create: { mutateAsync: write },
    update: { mutateAsync: write },
    complete: { mutateAsync: write },
    uncomplete: { mutateAsync: write },
  }),
}));
vi.mock("@/hooks/useEvents", () => ({ useEvents: () => ({ events: [] }) }));
vi.mock("@/hooks/useTransports", () => ({
  useTransports: () => ({ transports: [] }),
}));
vi.mock("@/hooks/useOrgMembers", () => ({
  useOrgMembers: () => ({ members: [] }),
}));

it("abre o checklist de 2028 filtrado, permite limpar o filtro e preserva as tarefas", async () => {
  const path = destinationPath({
    kind: "module",
    slug: "logistica",
    menu: "checklist",
    year: 2028,
    pending: true,
  });
  expect(path).toBe("/comissoes/logistica/checklist?pendentes=1");
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path!]}>
      <ChecklistPage />
    </MemoryRouter>,
  );
  expect(screen.getByRole("tab", { name: "Todas" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByText("Revisar a escala")).toBeVisible();
  expect(screen.queryByText("Separar os crachás")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Limpar" }));
  expect(await screen.findByText("Separar os crachás")).toBeVisible();
  expect(write).not.toHaveBeenCalled();
});

it("direciona o mês encerrado para a lista de concluídos e impede a combinação de filtros incompatíveis", () => {
  expect(destinationPath({ kind: "agenda", month: "2026-11" })).toBe(
    "/cronograma-eventos?view=completed&completedMonth=2026-11",
  );
  expect(
    destinationPath({ kind: "agenda", month: "2026-11", unit: "soy-summit" }),
  ).toBeNull();
  expect(destinationPath({ kind: "agenda", month: "2026-13" })).toBeNull();
  expect(
    destinationPath({
      kind: "module",
      slug: "soja-store",
      menu: "checklist",
      pending: true,
    }),
  ).toBeNull();
});
