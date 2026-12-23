import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Copy,
  Droplets,
  HelpCircle,
  MapPin,
  PlugZap,
  TriangleAlert,
  Wrench,
  Waves,
  Zap,
} from "lucide-react";
import { z } from "zod";
import { services, keyMaterial, privateURL, type Receipt } from "../domain";
import { errorText, external, InfraError } from "../api";
import { Field, Loading } from "../ui";
import { formValues } from "../forms";
import { exchange, publicFile, usePublicAction } from "./access";
import { Shell } from "./Shell";
const icons = {
  energy: PlugZap,
  fault: Zap,
  water: Droplets,
  sewage: Waves,
  maintenance: Wrench,
  other: HelpCircle,
};
const steps = ["Serviço", "Local", "Contato", "Revisão"];
const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .pipe(z.string().min(10).max(15));
export default function Request() {
  const [step, setStep] = useState(0),
    [type, choose] = useState<keyof typeof services>();
  const [info, setInfo] = useState<{
    open: boolean;
    edition: number;
    emergency?: string;
  }>();
  const [result, setResult] = useState<Receipt>(),
    [warning, setWarning] = useState<string>();
  const [progress, setProgress] = useState(0),
    [photoState, setPhotoState] = useState<"sending" | "failed" | "done">(),
    [photoError, setPhotoError] = useState(""),
    [copy, setCopy] = useState(false);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [secret] = useState(keyMaterial);
  const keys = useRef<string[]>([]),
    sending = useRef(false);
  const file = useRef<File | undefined>(undefined),
    heading = useRef<HTMLHeadingElement>(null);
  const op = usePublicAction();
  // The database may have committed an opening whose response never arrived.
  // Keep the reviewed body, invitation and command key together until a reply.
  const uncertain =
    op.failure != null &&
    (!(op.failure instanceof InfraError) || op.failure.unconfirmed);
  const load = () => {
    setWarning(undefined);
    void external<NonNullable<typeof info>>("info", "")
      .then(setInfo)
      .catch((e) => setWarning(errorText(e)));
  };
  useEffect(load, []);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  const sendFile = async () => {
    if (!file.current || sending.current) return;
    sending.current = true;
    try {
      setProgress(0);
      setPhotoError("");
      setPhotoState("sending");
      const { session, purpose } = await exchange(secret);
      if (purpose !== "track")
        throw new Error("Confirme o vínculo com a central antes de anexar.");
      if (!keys.current.length)
        keys.current = [crypto.randomUUID(), crypto.randomUUID()];
      await publicFile(
        session,
        file.current,
        "Foto do solicitante",
        keys.current,
        setProgress,
      );
      file.current = undefined;
      setPhotoState("done");
    } catch (e) {
      setPhotoError(
        e instanceof DOMException
          ? "Escolha outra imagem e tente novamente."
          : errorText(e),
      );
      setPhotoState("failed");
    } finally {
      sending.current = false;
    }
  };
  const link = privateURL("acompanhar", secret);
  const limited = result?.purpose === "receipt";
  if (result)
    return (
      <Shell title="Pedido recebido" edition={info?.edition}>
        <div className="if-stack">
          <div className="if-receipt">
            <Check size={28} />
            <strong>{result.receipt}</strong>
            <span>
              {services[type!]} · {details.location_hint}
            </span>
          </div>
          {limited ? (
            <>
              <p>
                A central vai conferir o vínculo com o pedido. Informe esta
                referência ao atendimento para validar seu contato.
              </p>
              {file.current && (
                <p className="if-alert" role="status">
                  A foto não foi enviada. Combine o envio com a central depois
                  da conferência.
                </p>
              )}
            </>
          ) : (
            <p>A central vai conferir o local e procurar pedidos repetidos.</p>
          )}
          <h2>Guarde seu link privado</h2>
          <p>
            {limited
              ? "Este link mostra apenas o recibo da sua solicitação."
              : "Use o link para consultar a resposta ou avisar que o acesso está livre. Compartilhe apenas com quem acompanha este pedido."}
          </p>
          <input
            aria-label="Seu link privado"
            type="password"
            autoComplete="off"
            value={link}
            readOnly
            onFocus={(e) => e.target.select()}
          />
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setWarning(undefined);
                setCopy(true);
              } catch {
                setWarning("Selecione o endereço acima para copiar.");
              }
            }}
          >
            <Copy size={18} />
            {copy ? "Link copiado" : "Copiar link"}
          </button>
          {warning && <p role="alert">{warning}</p>}
          {photoState === "sending" && <p role="status">Enviando foto…</p>}
          {photoState === "done" && <p role="status">Foto recebida.</p>}
          {photoState === "sending" && progress > 0 && progress < 100 && (
            <progress value={progress} max={100} aria-label="Compressão" />
          )}
          {photoState === "failed" && (
            <>
              <p role="alert" className="if-alert">
                Pedido registrado. A foto ainda não foi confirmada. {photoError}
              </p>
              <button onClick={sendFile}>Reenviar foto</button>
              <label className="if-field">
                <span>Escolher outra foto</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const replacement = e.currentTarget.files?.[0];
                    if (!replacement) return;
                    file.current = replacement;
                    keys.current = [];
                    void sendFile();
                  }}
                />
              </label>
            </>
          )}
          {photoState !== "sending" && (
            <a
              className="if-btn if-primary"
              href={link}
              referrerPolicy="no-referrer"
            >
              {limited
                ? "Ver recibo"
                : photoState === "failed"
                  ? "Acompanhar sem foto"
                  : "Acompanhar atendimento"}{" "}
              <ArrowRight size={18} />
            </a>
          )}
        </div>
      </Shell>
    );
  return (
    <Shell title="Solicitar atendimento" edition={info?.edition}>
      {!info ? (
        warning ? (
          <div className="if-stack">
            <p>{warning}</p>
            <button onClick={load}>Tentar novamente</button>
          </div>
        ) : (
          <Loading />
        )
      ) : !info.open ? (
        <p>
          A central não está recebendo pedidos por este formulário. Procure a
          sala da Infraestrutura.
        </p>
      ) : (
        <>
          <ol className="if-steps">
            {steps.map((name, i) => (
              <li
                key={name}
                aria-current={step === i ? "step" : undefined}
                data-past={step > i}
              >
                {name}
              </li>
            ))}
          </ol>
          <form
            className="if-stack if-public-request"
            onSubmit={async (e) => {
              e.preventDefault();
              setWarning(undefined);
              const form = e.currentTarget,
                data =
                  step === 3
                    ? details
                    : (formValues(form) as Record<string, string>);
              if (!type) {
                setWarning("Escolha o serviço.");
                return;
              }
              if (step === 2 && !phone.safeParse(data.phone).success) {
                setWarning("Informe o WhatsApp com DDD.");
                form.querySelector<HTMLInputElement>("[name=phone]")?.focus();
                return;
              }
              setDetails(data);
              if (step < 3) {
                setStep(step + 1);
                return;
              }
              const response = await op.run("open", secret, {
                ...data,
                service: type,
              });
              if (response) {
                setResult(response);
                if (response.purpose === "track") void sendFile();
              }
            }}
          >
            <h2 ref={heading} tabIndex={-1}>
              {
                [
                  "O que você precisa?",
                  "Onde a equipe deve ir?",
                  "Quem acompanha?",
                  "Confira antes de enviar",
                ][step]
              }
            </h2>
            <div hidden={step !== 0}>
              <div className="if-choices">
                {(Object.keys(services) as (keyof typeof services)[]).map(
                  (s) => {
                    const Icon = icons[s];
                    return (
                      <button
                        type="button"
                        key={s}
                        aria-pressed={type === s}
                        onClick={() => choose(s)}
                      >
                        <Icon size={22} />
                        {services[s]}
                        {type === s && <Check size={20} />}
                      </button>
                    );
                  },
                )}
              </div>
              <p className="if-alert">
                <TriangleAlert size={22} />
                {info.emergency ||
                  "Em situação de risco, procure imediatamente a equipe no parque. Não aguarde nesta fila."}
              </p>
            </div>
            <fieldset
              className="if-stack"
              hidden={step !== 1}
              disabled={step < 1}
            >
              <Field
                name="location_hint"
                maxLength={250}
                label="Código do ponto ou endereço do estande"
                placeholder="Quadra e lote ou pavilhão e estande"
                hint="Se tiver o código do mapa, digite-o como está na placa."
              />
              <Field
                name="sector"
                maxLength={120}
                label="Setor ou referência de acesso"
                optional
              />
              {type === "energy" && (
                <>
                  <Field
                    name="entry_code"
                    maxLength={70}
                    label="Identificação da entrada elétrica"
                    optional
                  />
                  <Field
                    name="ready"
                    label="O estande está pronto para receber a equipe"
                    type="checkbox"
                    optional
                  />
                  <Field
                    name="clear"
                    label="O acesso está livre"
                    type="checkbox"
                    optional
                  />
                  <small>
                    Se faltar algum preparo, registre o pedido agora. A central
                    orientará o próximo passo.
                  </small>
                </>
              )}
              <Field
                name="different"
                label="É outro problema, além de um pedido anterior"
                type="checkbox"
                optional
              />
            </fieldset>
            <fieldset
              className="if-stack"
              hidden={step !== 2}
              disabled={step < 2}
            >
              <Field
                name="company"
                label="Empresa ou expositor"
                autoComplete="organization"
                maxLength={200}
              />
              <Field
                name="contact"
                label="Nome de contato"
                autoComplete="name"
                maxLength={200}
              />
              <Field
                name="phone"
                label="WhatsApp com DDD"
                type="tel"
                autoComplete="tel"
                maxLength={30}
              />
              <Field
                name="email"
                label="E-mail"
                type="email"
                autoComplete="email"
                maxLength={254}
              />
              <Field
                name="description"
                label="O que está acontecendo?"
                maxLength={1200}
                type="textarea"
                rows={2}
              />
              <label className="if-field">
                <span>
                  <Camera size={16} /> Foto do local · opcional
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    file.current = e.currentTarget.files?.[0];
                  }}
                />
              </label>
            </fieldset>
            {step === 3 && type && (
              <div className="if-stack">
                <div className="if-hero">
                  <MapPin size={22} />
                  <h2>{details.location_hint}</h2>
                  <p>
                    {services[type]} {details.entry_code}
                  </p>
                </div>
                {details.sector && <small>Referência · {details.sector}</small>}
                <p>{details.description}</p>
                <div className="if-review-contact">
                  <strong>{details.company}</strong>
                  <span>{details.contact}</span>
                  <span>{details.phone}</span>
                  <span>{details.email}</span>
                </div>
                {type === "energy" && (
                  <p>
                    {details.ready && details.clear
                      ? "Estande pronto e acesso livre."
                      : "Ainda há preparativos. Aguarde a orientação da central."}
                  </p>
                )}
                {file.current && (
                  <p>
                    <Camera size={19} /> Uma foto será enviada com o pedido.
                  </p>
                )}
              </div>
            )}
            {(warning || (step === 3 && op.error)) && (
              <p role="alert" className="if-negative">
                {uncertain
                  ? "A confirmação não chegou. Quando a conexão voltar, reenvie o mesmo pedido para receber o protocolo."
                  : warning || op.error}
              </p>
            )}
            <div className="if-actions">
              {step > 0 && (
                <button
                  type="button"
                  disabled={op.pending || uncertain}
                  onClick={() => {
                    setStep(step - 1);
                    setWarning(undefined);
                  }}
                >
                  <ArrowLeft size={17} /> Voltar
                </button>
              )}
              <button
                className="if-primary"
                disabled={op.pending}
                formNoValidate={step === 3}
              >
                {op.pending
                  ? "Enviando…"
                  : uncertain
                    ? "Reenviar o mesmo pedido"
                    : step === 3
                      ? "Confirmar e enviar"
                      : "Continuar"}
                <ArrowRight size={18} />
              </button>
            </div>
          </form>
        </>
      )}
    </Shell>
  );
}
