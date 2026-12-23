import { stamp, type Page } from "../domain";
import type { Template } from "./Templates";

export const letterVariables = [
  "orgao",
  "setor",
  "assunto",
  "local",
  "prazo",
  "solicitacao",
  "cidade",
  "data",
  "numero",
  "destinatario",
  "texto",
  "signatario",
] as const;
export const phases = {
  draft: "Minuta",
  review: "Em revisão",
  numbering: "Aguardando número",
  signature: "Aguardando assinatura",
  signed: "Assinado",
  issued: "Emitido",
  sent: "Enviado sem resposta",
  answered: "Respondido",
  closed: "Encerrado",
  cancelled: "Cancelado",
};
export type Phase = keyof typeof phases;
export interface Attachment {
  id: string;
  caption: string;
  mime: string;
}
export interface LetterFields {
  agency: string;
  department?: string;
  recipient: string;
  city: string;
  date: string;
  subject: string;
  request: string;
  place: string;
  deadline?: string;
  body: string;
  signatory: string;
  work_id?: string;
  request_id?: string;
  location_id?: string;
  template_id?: string;
  template?: Template;
  attachments?: Attachment[];
  number?: string;
  signed_file_id?: string;
  issued_at?: string;
}
export interface LetterVersion extends LetterFields {
  id: string;
  revision: number;
  version: number;
  state: Phase;
  updated_at: string;
  overdue?: boolean;
}
export interface Letter extends LetterVersion {
  versions: LetterVersion[];
  history: {
    at: string;
    state: Phase;
    author?: string;
    revision: number;
    version: number;
    reason?: string;
    manual?: boolean;
    file_id?: string;
    protocol?: string;
  }[];
}
export interface LettersPage extends Page<LetterVersion> {
  counts: Partial<Record<Phase | "all" | "overdue", number>>;
  numbering_scope?: string;
}

export function letterDate(iso?: string) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  const when = new Date(iso + "T12:00:00Z");
  return (
    when
      .toLocaleDateString("pt-BR", {
        dateStyle: "long",
        timeZone: "UTC",
      })
      .replace(/^1 /, "1º ") + "."
  );
}

export function composeLetter(source: Partial<LetterFields>) {
  const variables: Record<(typeof letterVariables)[number], string> = {
    orgao: source.agency || "",
    setor: source.department || "",
    destinatario: source.recipient || "",
    assunto: source.subject || "",
    local: source.place || "",
    solicitacao: source.request || "",
    cidade: source.city || "",
    data: source.date ? stamp(source.date) : "",
    prazo: source.deadline ? stamp(source.deadline) : "",
    numero: source.number || "",
    texto: source.body || "",
    signatario: source.signatory || "",
  };
  const template =
    source.template?.body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, "{{$1}}") ?? "";
  const content = template.replace(
    /\{\{([a-z_]+)\}\}/g,
    (token, key: string) =>
      Object.hasOwn(variables, key)
        ? variables[key as keyof typeof variables]
        : token,
  );
  return {
    heading: "Ofício" + (source.number ? " nº " + source.number : ""),
    date: [variables.cidade, letterDate(source.date)]
      .filter(Boolean)
      .join(", "),
    to: [variables.orgao, variables.setor, variables.destinatario].filter(
      Boolean,
    ),
    subject: variables.assunto,
    body: [
      content,
      ...(template.includes("{{texto}}") ? [] : [variables.texto]),
    ]
      .filter(Boolean)
      .join("\n\n"),
    request: template.includes("{{solicitacao}}") ? "" : variables.solicitacao,
    place: template.includes("{{local}}") ? "" : variables.local,
    deadline: template.includes("{{prazo}}") ? "" : variables.prazo,
    signer: variables.signatario,
    attachments: (source.attachments ?? []).map((item) => item.caption),
  };
}
