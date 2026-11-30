import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/pages/LoginPage";

const authMocks = vi.hoisted(() => ({
  signIn: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    signIn: authMocks.signIn,
    user: null,
    loading: false,
  }),
}));

function LocationMarker() {
  const location = useLocation();
  return (
    <output data-testid="current-location">{`${location.pathname}${location.search}`}</output>
  );
}

function renderLogin(path = "/login/cronograma-eventos", returnTo?: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/login/:moduleSlug"
          element={
            <>
              <LoginPage returnTo={returnTo} />
              <LocationMarker />
            </>
          }
        />
        <Route path="*" element={<LocationMarker />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("experiência de autenticação Fenasoja 2028", () => {
  beforeEach(() => {
    authMocks.signIn.mockReset();
    localStorage.clear();
  });

  it("apresenta a identidade clean da Agenda FENASOJA", () => {
    renderLogin();

    const heroBrand = screen.getByRole("img", {
      name: "Fenasoja 2028",
    });

    expect(heroBrand).toBeInTheDocument();
    expect(heroBrand.querySelector("img")).toHaveAttribute(
      "src",
      "/alvorada/fenasoja-symbol-official.png",
    );
    expect(screen.getByRole("heading", { name: "Agenda FENASOJA" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Entrar" })).toBeInTheDocument();
    expect(screen.queryByText("Módulo selecionado")).not.toBeInTheDocument();
    expect(screen.queryByText("Identificação segura")).not.toBeInTheDocument();
    expect(screen.queryByText("Acesso restrito")).not.toBeInTheDocument();
    expect(screen.queryByText("Ciclo estratégico")).not.toBeInTheDocument();

    expect(screen.queryByText("Acesso protegido")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Capacidades do ambiente"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Calendário estratégico"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Linha do tempo")).not.toBeInTheDocument();
    expect(screen.queryByText("Reuniões centrais")).not.toBeInTheDocument();
    expect(screen.queryByText("Decisões do ciclo")).not.toBeInTheDocument();
  });

  it("mantém o e-mail real em minúsculas apesar do tratamento visual em maiúsculas", () => {
    renderLogin();

    const email = screen.getByLabelText("E-mail");
    fireEvent.change(email, { target: { value: "usuario@fenasoja.com.br" } });

    expect(email).toHaveValue("usuario@fenasoja.com.br");
    expect(email.closest('[data-field="email"]')).toBeInTheDocument();
  });

  it("expõe validação local próxima aos campos sem chamar a autenticação", () => {
    renderLogin();

    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    expect(screen.getByText("Informe seu e-mail.")).toBeInTheDocument();
    expect(screen.getByText("Informe sua senha.")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByLabelText("E-mail")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Senha")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("E-mail")).toHaveFocus();
    expect(authMocks.signIn).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "email-invalido" },
    });
    expect(screen.getByText("Digite um e-mail válido.")).toBeInTheDocument();
  });

  it("direciona o foco ao primeiro campo ainda inválido", () => {
    renderLogin();

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "usuario@fenasoja.com.br" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    expect(screen.getByLabelText("Senha")).toHaveFocus();
    expect(authMocks.signIn).not.toHaveBeenCalled();
  });

  it("oferece visibilidade de senha com nome e estado acessíveis", () => {
    renderLogin();

    const password = screen.getByLabelText("Senha");
    const toggle = screen.getByRole("button", { name: "Mostrar senha" });

    expect(password).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(toggle);

    expect(password).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: "Ocultar senha" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("mantém a autenticação real e apresenta o erro retornado sem alterar o destino", async () => {
    authMocks.signIn.mockResolvedValue({
      error: new Error("invalid credentials"),
    });
    renderLogin();

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "usuario@fenasoja.com.br" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "senha-segura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    await waitFor(() => {
      expect(authMocks.signIn).toHaveBeenCalledWith(
        "usuario@fenasoja.com.br",
        "senha-segura",
      );
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "E-mail ou senha incorretos. Confira suas credenciais e tente novamente.",
    );
    expect(screen.getByTestId("current-location")).toHaveTextContent(
      "/login/cronograma-eventos",
    );
    expect(
      screen.getByRole("button", { name: "Entrar no sistema" }),
    ).toBeEnabled();
  });

  it("preserva o redirect do módulo após autenticação bem-sucedida", async () => {
    authMocks.signIn.mockResolvedValue({ error: null });
    renderLogin();

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "usuario@fenasoja.com.br" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "senha-segura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    expect(
      await screen.findByRole("button", { name: "Acesso confirmado" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "Acesso confirmado. Redirecionando para o ambiente selecionado.",
      ),
    ).toHaveAttribute("role", "status");

    await waitFor(
      () => {
        expect(screen.getByTestId("current-location")).toHaveTextContent(
          "/cronograma-eventos",
        );
      },
      { timeout: 1_500 },
    );
  });

  it("contextualiza e preserva o destino independente de Restaurante e Arena", async () => {
    authMocks.signIn.mockResolvedValue({ error: null });
    renderLogin("/login/eventos-restaurante-arena");

    expect(
      screen.getByRole("heading", { name: "Agenda Restaurante e Arena" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Agenda Restaurante e Arena").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("Reservas, aprovações e contrapartidas em um ambiente único."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "usuario@fenasoja.com.br" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "senha-segura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    await waitFor(
      () => {
        expect(screen.getByTestId("current-location")).toHaveTextContent(
          "/eventos-restaurante-arena",
        );
      },
      { timeout: 1_500 },
    );
  });

  it("apresenta o acesso do Mapa Comercial sem capacidades ou linguagem da Logística", () => {
    renderLogin("/login/mapa-comercial");

    expect(
      screen.getByRole("heading", { name: "Mapa Comercial" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Gestão visual dos espaços, lotes e disponibilidade do parque.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Entrar no sistema" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Voltar ao portal" }),
    ).toHaveAttribute("href", "/portal");

    expect(screen.queryByText("Acesso protegido")).not.toBeInTheDocument();
    expect(screen.queryByText("Capacidades do ambiente")).not.toBeInTheDocument();
    expect(screen.queryByText("Módulo selecionado")).not.toBeInTheDocument();
    expect(screen.queryByText("Acesso restrito")).not.toBeInTheDocument();
    expect(screen.queryByText("Parque mapeado")).not.toBeInTheDocument();
    expect(screen.queryByText("Estruturas oficiais")).not.toBeInTheDocument();
    expect(screen.queryByText("Disponibilidade")).not.toBeInTheDocument();
    expect(screen.queryByText("Situação comercial")).not.toBeInTheDocument();
    expect(screen.queryByText("Contratos")).not.toBeInTheDocument();
    expect(screen.queryByText("Histórico conectado")).not.toBeInTheDocument();
    expect(screen.queryByText("Acesso controlado")).not.toBeInTheDocument();
    expect(screen.queryByText("Perfis e permissões")).not.toBeInTheDocument();
  });

  it("preserva o redirect dedicado do Mapa Comercial após autenticação", async () => {
    authMocks.signIn.mockResolvedValue({ error: null });
    renderLogin("/login/mapa-comercial");

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "usuario@fenasoja.com.br" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "senha-segura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    await waitFor(
      () => {
        expect(screen.getByTestId("current-location")).toHaveTextContent(
          "/mapa-comercial",
        );
      },
      { timeout: 1_500 },
    );
  });

  it("apresenta o Financeiro com identidade própria, wordmark limpo e formulário objetivo", () => {
    const { container } = renderLogin("/login/financeiro-gerencial");

    const screenRoot = container.querySelector(
      '.auth-screen[data-module="financeiro-gerencial"]',
    );
    const brand = screen.getByRole("img", { name: "Fenasoja 2028" });

    expect(screenRoot).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Financeiro" })).toBeInTheDocument();
    expect(screen.getByText("Gestão financeira institucional")).toBeInTheDocument();
    expect(screen.getByText("Acesso financeiro")).toBeInTheDocument();
    expect(
      screen.getByText("Use seu e-mail e senha institucionais."),
    ).toBeInTheDocument();

    expect(brand.querySelector('[data-soybean-wordmark="true"]')).toBeNull();
    expect(screen.queryByTestId("login-brand-soybean")).not.toBeInTheDocument();
    expect(container.querySelectorAll(".financial-login__trajectory")).toHaveLength(2);
    expect(container.querySelector(".financial-login__balance-point")).toBeInTheDocument();
    expect(container.querySelector(".financial-login__signature")).toHaveAttribute(
      "aria-hidden",
      "true",
    );

    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar no sistema" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar ao portal" })).toHaveAttribute(
      "href",
      "/portal",
    );

    expect(screen.queryByText("Ambiente seguro")).not.toBeInTheDocument();
    expect(screen.queryByText("das comissões")).not.toBeInTheDocument();
    expect(screen.queryByText("Capacidades do ambiente")).not.toBeInTheDocument();
    expect(screen.queryByText("Módulo selecionado")).not.toBeInTheDocument();
    expect(screen.queryByText("Agenda operacional")).not.toBeInTheDocument();
    expect(screen.queryByText("Equipe conectada")).not.toBeInTheDocument();
    expect(screen.queryByText("Dados do módulo")).not.toBeInTheDocument();
    expect(screen.queryByText("Acesso restrito")).not.toBeInTheDocument();
  });

  it("preserva o destino protegido do Financeiro após autenticação", async () => {
    authMocks.signIn.mockResolvedValue({ error: null });
    renderLogin("/login/financeiro-gerencial");

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "usuario@fenasoja.com.br" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "senha-segura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    expect(
      await screen.findByRole("button", { name: "Acesso confirmado" }),
    ).toBeDisabled();
    await waitFor(
      () => {
        expect(screen.getByTestId("current-location")).toHaveTextContent(
          "/comissoes/financeiro-gerencial/dashboard",
        );
      },
      { timeout: 1_500 },
    );
  });

  it("apresenta a identidade Exporural com a colheita contida somente no título Rural", () => {
    const { container } = renderLogin("/login/exporural");

    expect(screen.getByRole("heading", { name: "Exporural" })).toBeInTheDocument();
    expect(screen.queryByText("Comissão Fenasoja 2028")).not.toBeInTheDocument();
    expect(screen.queryByText("Mapa Comercial")).not.toBeInTheDocument();
    expect(screen.queryByText("Segmento exclusivo e acesso protegido")).not.toBeInTheDocument();
    expect(screen.getByRole("img", {
      name: "Fenasoja 2028, Gestão comercial por comissão",
    }).querySelector('[data-soybean-wordmark="true"]')).toBeInTheDocument();
    expect(screen.getByTestId("login-brand-soybean")).toBeInTheDocument();
    expect(container.querySelector(".commission-login-title__expo img")).toBeNull();
    expect(
      container.querySelector('.commission-login-title__rural img[src="/commissions/exporural-harvester.webp"]'),
    ).toBeInTheDocument();
    expect(container.querySelector('[data-commission-theme="rural"]')).toBeInTheDocument();
    expect(screen.queryByText("Capacidades do ambiente")).not.toBeInTheDocument();
  });

  it("apresenta a identidade institucional exclusiva de Indústria, Comércio e Serviços", () => {
    const { container } = renderLogin("/login/industria-comercio-servicos");

    expect(screen.getByRole("heading", {
      name: "Indústria, Comércio e Serviços",
    })).toBeInTheDocument();
    expect(container.querySelector('[data-commission-theme="industry"]')).toBeInTheDocument();
    expect(container.querySelectorAll(".commission-login-industry-structure i")).toHaveLength(4);
    expect(screen.queryByText("Comissão Fenasoja 2028")).not.toBeInTheDocument();
    expect(screen.queryByText("Mapa Comercial")).not.toBeInTheDocument();
    expect(screen.queryByText("Segmento exclusivo e acesso protegido")).not.toBeInTheDocument();
    expect(screen.getByRole("img", {
      name: "Fenasoja 2028, Gestão comercial por comissão",
    }).querySelector('[data-soybean-wordmark="true"]')).toBeInTheDocument();
    expect(screen.getByTestId("login-brand-soybean")).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
  });

  it.each([
    ["/login/exporural", "/comissoes/exporural/mapa-comercial"],
    [
      "/login/industria-comercio-servicos",
      "/comissoes/industria-comercio-servicos/mapa-comercial",
    ],
  ])("preserva o destino protegido de %s", async (loginPath, destination) => {
    authMocks.signIn.mockResolvedValue({ error: null });
    renderLogin(loginPath);

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "usuario@fenasoja.com.br" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "senha-segura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

    await waitFor(
      () => expect(screen.getByTestId("current-location")).toHaveTextContent(destination),
      { timeout: 1_500 },
    );
  });

  it("envia os valores preenchidos pelo gerenciador de senhas no login da Gastronomia", async () => {
    authMocks.signIn.mockResolvedValue({ error: new Error("invalid credentials") });
    renderLogin("/login/gastronomia");
    const email = screen.getByLabelText<HTMLInputElement>("E-mail");
    const password = screen.getByLabelText<HTMLInputElement>("Senha");
    expect(email.autocomplete).toBe("email");
    expect(password.autocomplete).toBe("current-password");
    // Some password managers populate the DOM before React receives change events.
    email.value = "autofill@example.invalid";
    password.value = "credencial-sintetica";
    fireEvent.submit(password.closest("form")!);
    await waitFor(() => expect(authMocks.signIn).toHaveBeenCalledWith("autofill@example.invalid", "credencial-sintetica"));
    await screen.findByText("E-mail ou senha incorretos. Confira suas credenciais e tente novamente.");
    expect(email).toHaveValue("autofill@example.invalid");
    expect(password).toHaveValue("credencial-sintetica");
  });

  it("retoma o destino e o dia selecionados na Gastronomia após autenticar", async () => {
    const destination = "/comissoes/gastronomia/gastos-por-ponto?dia=2028-05-02&ponto=ponto-de-validacao";
    authMocks.signIn.mockResolvedValue({ error: null });
    renderLogin("/login/gastronomia", destination);
    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "operadora@example.invalid" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "senha-ficticia" },
    });
    const form = screen.getByLabelText("Senha").closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(authMocks.signIn).toHaveBeenCalledTimes(1);
    expect(authMocks.signIn).toHaveBeenCalledWith("operadora@example.invalid", "senha-ficticia");
    await waitFor(
      () => expect(screen.getByTestId("current-location").textContent).toBe(destination),
      { timeout: 1500 },
    );
  });

  it("falha de modo seguro para um slug de login inexistente", () => {
    renderLogin("/login/comissao-inexistente");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Esta comissão não está configurada.",
    );
    expect(screen.getByRole("link", { name: "Voltar ao portal" })).toHaveAttribute(
      "href",
      "/portal",
    );
    expect(screen.queryByLabelText("E-mail")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Senha")).not.toBeInTheDocument();
  });
});
