import { type ReactNode } from "react";
import { FenasojaBrand } from "@/components/brand/FenasojaBrand";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Field, Loading } from "../ui";
import type { useRestrictedLink } from "./access";
import "../infra.css";

export function Shell({
  children,
  title,
  edition,
  restricted = false,
}: {
  children: ReactNode;
  title: string;
  edition?: number;
  restricted?: boolean;
}) {
  return (
    <main className="infra if-public">
      <header>
        <FenasojaBrand
          compact
          tone="dark"
          showEdition={!edition || edition === 2028}
        />
        <span>
          Infraestrutura{edition && edition !== 2028 ? " · " + edition : ""}
        </span>
      </header>
      <article>
        <h1>{title}</h1>
        {children}
      </article>
      <footer>
        {restricted ? (
          <span>
            <LockKeyhole size={16} /> Acesso restrito ao convite
          </span>
        ) : (
          <>
            <a href="/infra/solicitar">Novo pedido</a>
            <a href="/infra/acompanhar">Acompanhar pedido</a>
          </>
        )}
      </footer>
    </main>
  );
}
export function Access({
  link,
  invitation = false,
}: {
  link: ReturnType<typeof useRestrictedLink>;
  invitation?: boolean;
}) {
  return link.loading ? (
    <Loading>Validando seu acesso…</Loading>
  ) : (
    <form
      className="if-stack"
      onSubmit={(e) => {
        e.preventDefault();
        void link.open(String(new FormData(e.currentTarget).get("link")));
        e.currentTarget.reset();
      }}
    >
      <p>
        <LockKeyhole size={19} />{" "}
        {invitation
          ? "Abra o convite enviado pela Infraestrutura ou cole o link privado."
          : "Use o link recebido no pedido. O número do protocolo sozinho não dá acesso."}
      </p>
      <Field
        label="Link privado"
        name="link"
        type="password"
        maxLength={500}
        autoComplete="off"
      />
      {link.error && (
        <>
          <p role="alert" className="if-negative">
            {link.error}
          </p>
          {link.canRetry && (
            <button type="button" onClick={link.renew}>
              Tentar novamente com este link
            </button>
          )}
        </>
      )}
      <button className="if-primary">
        Acessar <ArrowRight size={19} />
      </button>
      <p className="if-hint">
        Se perdeu o link ou se ele venceu, peça outro à central. A equipe vai
        confirmar seu contato.
      </p>
    </form>
  );
}

// Keep the original controls, especially the native file picker, mounted
// until exchange and the current form projection both complete.
export function Revalidating({
  link,
  children,
}: {
  link: Pick<
    ReturnType<typeof useRestrictedLink>,
    "loading" | "error" | "renew"
  >;
  children: ReactNode;
}) {
  const suspended = link.loading || !!link.error;
  return (
    <>
      {link.loading ? (
        <Loading>Validando seu acesso…</Loading>
      ) : link.error ? (
        <div className="if-stack">
          <p role="alert">{link.error}</p>
          <button type="button" onClick={link.renew}>
            Revalidar acesso
          </button>
        </div>
      ) : null}
      <div
        style={{ display: suspended ? "none" : "contents" }}
        inert={suspended}
      >
        {children}
      </div>
    </>
  );
}
