import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Clock, CloudOff, RefreshCw } from "lucide-react";
import { services, states, stamp } from "../domain";
import { external, errorText, InfraError } from "../api";
import { usePublicAction, useRestrictedLink } from "./access";
import { Shell, Access } from "./Shell";
import { Field, Loading } from "../ui";

interface Status {
  receipt: string;
  location?: string;
  service?: keyof typeof services;
  state: keyof typeof states;
  reply?: string;
  version?: number;
  updated_at?: string;
}
function Card({ session, renew }: { session: string; renew: () => void }) {
  const action = usePublicAction();
  const [data, set] = useState<Status>(),
    [error, setError] = useState<string>(),
    [reading, busy] = useState(false);
  const current = useRef({ generation: 0 });
  const load = useCallback(async () => {
    const seq = ++current.current.generation;
    busy(true);
    try {
      if (!navigator.onLine)
        throw new InfraError("Sem rede. Última leitura disponível.", "offline");
      const result = await external<Status>("status", session);
      if (seq !== current.current.generation) return;
      set((old) =>
        old && (old.version ?? -1) > (result.version ?? -1) ? old : result,
      );
      setError(undefined);
    } catch (e) {
      if (seq !== current.current.generation) return;
      setError(errorText(e));
      if (!(e instanceof InfraError && e.code === "offline")) set(undefined);
    } finally {
      if (seq === current.current.generation) busy(false);
    }
  }, [session]);
  useEffect(() => {
    const requests = current.current;
    const check = () => {
      if (!document.hidden) void load();
    };
    check();
    const timer = setInterval(check, 15000);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      requests.generation++;
      clearInterval(timer);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [load]);
  if (!data)
    return error ? (
      <div role="alert" className="if-stack">
        <p>{error}</p>
        <button onClick={renew}>Validar acesso novamente</button>
      </div>
    ) : (
      <Loading />
    );
  return (
    <div className="if-stack">
      <div className="if-hero if-track-status">
        <span>{data.receipt}</span>
        <h2 aria-live="polite">{states[data.state]}</h2>
        <p>
          {data.location} {data.service && "· " + services[data.service]}
        </p>
      </div>
      {error && (
        <p className="if-alert" role="alert">
          <CloudOff size={19} />
          {error}
        </p>
      )}
      <p>
        {data.reply ||
          "A central está conferindo o vínculo do pedido. Se precisar, informe a referência acima ao atendimento."}
      </p>
      {data.state === "exhibitor" && data.version != null && (
        <form
          className="if-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await action.run("ready", session, {
                version: data.version,
                confirmed: true,
              })
            )
              await load();
          }}
        >
          <Field
            name="ready"
            type="checkbox"
            label="Resolvi o impedimento e o acesso está livre."
          />
          <p className="if-hint">
            O pedido volta ao fim da fila desta prioridade, com o mesmo
            protocolo.
          </p>
          <button className="if-primary" disabled={action.pending || !!error}>
            <Check size={20} />
            Já está pronto
          </button>
          {action.error && (
            <p role="alert" className="if-negative">
              {action.error}
            </p>
          )}
        </form>
      )}
      <div className="if-section if-track-refresh">
        {data.updated_at && (
          <small>
            <Clock size={15} /> {stamp(data.updated_at)}
          </small>
        )}
        <button type="button" disabled={reading} onClick={load}>
          <RefreshCw size={18} className={reading ? "if-spin" : ""} />
          Atualizar
        </button>
      </div>
    </div>
  );
}
export default function Track() {
  const link = useRestrictedLink(),
    session = link.state?.session;
  return (
    <Shell title="Meu atendimento">
      {!session ? (
        <Access link={link} />
      ) : (
        <Card key={session} session={session} renew={link.renew} />
      )}
    </Shell>
  );
}
