import { useDeferredValue, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ChevronDown,
  ClipboardCheck,
  FilePenLine,
  Hash,
  Inbox,
  Landmark,
  Mail,
  MapPin,
  PenLine,
  SlidersHorizontal,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { Finder } from "../Finder";
import { useRead, useScope } from "../scope";
import { PageHeader, Empty, Pager, Resource } from "../ui";
import { EditLetter } from "./LetterEditor";
import { Deadline, Progress, Status } from "./LetterStatus";
import { Templates } from "./Templates";
import {
  phases,
  type Letter,
  type LettersPage,
  type LetterVersion,
} from "./letterModel";
import { Paper } from "./LetterPaper";

const tabs = [
  ["all", "Todos", Inbox],
  ["draft", "Minutas", FilePenLine],
  ["review", "Em revisão", ClipboardCheck],
  ["numbering", "Sem número", Hash],
  ["signature", "Sem assinatura", PenLine],
  ["sent", "Sem resposta", Mail],
  ["overdue", "Vencidos", TriangleAlert],
] as const;
const filters = { all: "Todos", ...phases, overdue: "Prazo vencido" };
type Filter = keyof typeof filters;
function Filters({
  state,
  change,
  counts,
}: {
  state: Filter;
  change: (target: Filter) => void;
  counts?: LettersPage["counts"];
}) {
  return (
    <div className="if-mail-tools" role="group" aria-label="Filtrar ofícios">
      {tabs.map(([k, name, Icon]) => (
        <button
          key={k}
          type="button"
          data-filter={k}
          aria-pressed={state === k}
          onClick={() => change(k === state ? "all" : k)}
        >
          <Icon size={16} />
          {name}
          {counts && <b>{counts[k] ?? 0}</b>}
        </button>
      ))}
      <label
        className="if-mail-filter"
        data-filtered={!tabs.some((t) => t[0] === state)}
      >
        <SlidersHorizontal size={16} />
        <span className="if-mail-short">
          {tabs.some((t) => t[0] === state) ? "Situação" : filters[state]}
        </span>
        <span className="if-mail-full">
          {state === "all" ? "Todas as situações" : filters[state]}{" "}
          {counts && "(" + counts[state] + ")"}
        </span>
        <ChevronDown size={16} />
        <select
          aria-label="Situação"
          value={state}
          onChange={(e) => change(e.target.value as Filter)}
        >
          {(Object.keys(filters) as Filter[]).map((k) => (
            <option key={k} value={k}>
              {k === "all" ? "Todas as situações" : filters[k]}
              {counts && " (" + (counts[k] ?? 0) + ")"}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Correspondence({
  letter: l,
  selected,
  select,
  full,
}: {
  letter: LetterVersion;
  selected: boolean;
  select: () => void;
  full?: Letter;
}) {
  const [closed, collapse] = useState(false);
  const expanded = selected && !closed;
  const s = useScope(),
    reduce = useReducedMotion(),
    title = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selected && s.letters.restore && title.current) {
      s.letters.restore = false;
      title.current.focus({ preventScroll: true });
      title.current.scrollIntoView({ block: "nearest" });
    }
  }, [selected, s.letters]);
  return (
    <article className="if-mail-row" data-selected={selected}>
      <button
        className="if-mail-pick"
        type="button"
        onClick={() => {
          collapse(expanded);
          select();
        }}
        aria-expanded={expanded}
        ref={title}
      >
        <span className="sr-only">Resumo do ofício</span>
        <span className="if-mail-meta">
          <Status letter={l} />
          {l.number && <b>Nº {l.number}</b>}
          <Deadline letter={l} />
        </span>
        <span className="if-mail-name">
          <span className="if-mail-institution">
            <Landmark size={23} />
          </span>
          <span>
            <strong>{l.subject}</strong>
            <span>{[l.agency, l.department].filter(Boolean).join(" · ")}</span>
          </span>
          <ChevronDown size={18} className="if-drop" aria-hidden />
        </span>
      </button>
      {expanded && (
        <motion.div
          className="if-mail-excerpt"
          initial={reduce ? false : { opacity: 0.55, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.15 }}
        >
          <div className="if-mail-destination">
            <span>
              <UserRound size={16} />
              {l.recipient}
            </span>
            <span>
              <MapPin size={16} />
              {l.place}
            </span>
          </div>
          <p>{l.request}</p>
          <Progress letter={l} />
        </motion.div>
      )}
      <footer>
        <small>Versão {l.revision}</small>
        {selected && s.can("office") && full && full.state === "draft" && (
          <EditLetter letter={full} />
        )}
        <Link
          className="if-btn"
          to={s.href("oficios/" + l.id, s.filters)}
          onClick={() => {
            s.letters.selected = l.id;
            s.letters.restore = true;
          }}
        >
          Abrir ofício <ArrowRight size={16} />
        </Link>
      </footer>
    </article>
  );
}

export function InboxList() {
  const s = useScope(),
    memory = s.letters;
  const [q, search] = useState(memory.q ?? ""),
    [offset, move] = useState(memory.offset ?? 0);
  const [choice, select] = useState(memory.selected);
  const state =
    s.filters.estado && Object.hasOwn(filters, s.filters.estado)
      ? (s.filters.estado as Filter)
      : "all";
  const limit = 10,
    needle = useDeferredValue(q.trim());
  const query = useRead<LettersPage>("letters", {
    ...s.period,
    q: needle || undefined,
    state: state !== "all" ? state : undefined,
    offset,
    limit,
  });
  const rows = query.value?.rows;
  const active = rows?.find((l) => l.id === choice) ?? rows?.[0];
  const letter = useRead<Letter>("letter", { id: active?.id }, !!active);
  function reset() {
    move(0);
    select(undefined);
  }
  function clear() {
    reset();
    search("");
    s.update({
      estado: undefined,
      de: undefined,
      ate: undefined,
      setor: undefined,
    });
  }
  useEffect(() => {
    memory.q = q;
    memory.offset = offset;
    memory.selected = choice;
  }, [memory, q, offset, choice]);
  const filtered = !!(
    q ||
    offset ||
    s.filters.de ||
    s.filters.ate ||
    s.filters.setor ||
    state !== "all"
  );
  return (
    <>
      <PageHeader
        title="Ofícios e solicitações"
        styleName="if-mail-head"
        search={
          <Finder
            label="Buscar por número, órgão ou assunto"
            placeholder="Número, órgão ou assunto"
            compact="Buscar ofício"
            shortcut
            value={q}
            onChange={(value) => {
              search(value);
              reset();
            }}
            busy={query.isFetching}
          />
        }
      >
        {s.can("office") && <EditLetter />}
      </PageHeader>
      <Filters
        state={state}
        change={(k) => {
          reset();
          s.update({ estado: k === "all" ? undefined : k });
        }}
        counts={query.value?.counts}
      />
      <Resource query={query}>
        {(page) => {
          return (
            <div className="if-mail-inbox" data-empty={!active}>
              <div className="if-mail-list">
                <div className="if-mail-title">
                  <h2>
                    <Inbox size={20} />
                    Correspondências{" "}
                    <span aria-live="polite">{page.total}</span>
                  </h2>
                  <small>
                    <Hash size={15} />
                    {page.numbering_scope || "Numeração a confirmar"}
                  </small>
                </div>
                {page.rows.map((l) => (
                  <Correspondence
                    key={l.id}
                    letter={l}
                    full={l === active ? letter.value : undefined}
                    selected={l === active}
                    select={() => select(l.id)}
                  />
                ))}
                {!active &&
                  (filtered ? (
                    <Empty
                      title="Nenhum resultado neste filtro"
                      action={
                        <button type="button" onClick={clear}>
                          Limpar filtros
                        </button>
                      }
                    />
                  ) : (
                    <Empty title="Nenhum ofício cadastrado">
                      {s.can("office")
                        ? "Use Novo ofício para iniciar uma minuta."
                        : null}
                    </Empty>
                  ))}
                <Pager
                  offset={offset}
                  total={page.total}
                  set={(n) => {
                    move(n);
                    select(undefined);
                  }}
                  limit={limit}
                />
                <Templates kind="letter" />
              </div>
              {active && (
                <div className="if-mail-current">
                  <Resource query={letter}>
                    {(l) => <Paper key={l.id} letter={l} />}
                  </Resource>
                </div>
              )}
            </div>
          );
        }}
      </Resource>
    </>
  );
}
