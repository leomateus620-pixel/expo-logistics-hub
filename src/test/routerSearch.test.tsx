import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Link, useLocation, useSearchParams } from "@/lib/app-router";
import { MemoryRouter } from "@/lib/app-router-testing";
import {
  parsePlainSearch,
  stringifyPlainSearch,
} from "@/lib/search-serialization";

function AgendaLink() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  return (
    <>
      <Link to="/cronograma-eventos?area=A&area=B&next=/portal?ano=2028#item">
        Agenda
      </Link>
      <button
        onClick={() =>
          setParams(
            (current) => {
              current.set("timelineYear", "2028");
              return current;
            },
            { replace: true },
          )
        }
      >
        Ano
      </button>
      <output>
        {[
          location.pathname,
          ...params.getAll("area"),
          params.get("next"),
          params.get("timelineYear"),
        ].join("|")}
      </output>
    </>
  );
}

describe("Compatibilidade das consultas da Agenda", () => {
  it("mantém parâmetros repetidos e interrogações no link e ao atualizar o ano", async () => {
    render(
      <MemoryRouter>
        <AgendaLink />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toContain(
      "area=A&area=B&next=%2Fportal%3Fano%3D2028#item",
    );
    fireEvent.click(link);
    await screen.findByText("/cronograma-eventos|A|B|/portal?ano=2028|");
    fireEvent.click(screen.getByRole("button"));
    await screen.findByText("/cronograma-eventos|A|B|/portal?ano=2028|2028");
  });

  it("preserva valores vazios, zeros e nomes de propriedades do objeto", () => {
    const query = "?ano=0028&tag=&tag=0&constructor=a&__proto__=b";
    expect(stringifyPlainSearch(parsePlainSearch(query))).toBe(query);
  });
});
