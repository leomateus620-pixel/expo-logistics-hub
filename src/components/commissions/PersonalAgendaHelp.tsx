import { ChevronDown, CircleHelp } from "lucide-react";

export function PersonalAgendaHelp({
  service,
}: {
  service: "google" | "push";
}) {
  const google = service === "google";
  return (
    <details className="personal-agenda-help">
      <summary>
        <CircleHelp size={17} aria-hidden="true" />
        {google ? "Como conectar pela primeira vez" : "Como permitir os avisos"}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {google ? (
        <ol>
          <li>
            Na primeira conexão, escolha <strong>Conectar Google Agenda</strong>
            .
          </li>
          <li>Selecione sua conta no Google e autorize o acesso.</li>
          <li>
            Volte aqui e confira se aparece{" "}
            <strong>Google Agenda conectado</strong>.
          </li>
        </ol>
      ) : (
        <ol>
          <li>
            No aparelho que vai receber os lembretes, toque em{" "}
            <strong>Ativar avisos</strong>.
          </li>
          <li>
            Se o navegador pedir permissão, escolha <strong>Permitir</strong>.
          </li>
          <li>
            Confira a mensagem <strong>Avisos ativos neste aparelho</strong>.
          </li>
        </ol>
      )}
    </details>
  );
}
