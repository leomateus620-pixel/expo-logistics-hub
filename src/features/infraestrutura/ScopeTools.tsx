import { useId, useState } from "react";
import {
  CalendarRange,
  Check,
  MapPin,
  RotateCcw,
  UsersRound,
} from "lucide-react";
import { address, dateKey, specialties } from "./domain";
import { useRead, useScope } from "./scope";
import { Modal } from "./ui";
import "./filters.css";
function Tune() {
  return (
    <svg
      className="if-tune"
      aria-hidden
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <path d="M3 7h18M3 17h18" />
      <rect x="5.6" y="4" width="5.8" height="6" rx="2.2" />
      <rect x="12.6" y="14" width="5.8" height="6" rx="2.2" />
    </svg>
  );
}
const schedule = new Set([
  "equipes",
  "obras",
  "avanco-fisico",
  "seguranca-do-trabalho",
]);
function DatesAndArea({
  path,
  close,
  clear,
}: {
  path: string;
  close: () => void;
  clear: string;
}) {
  const s = useScope(),
    list = useId(),
    f = s.filters;
  const area = useRead<string[]>("sectors");
  const [de, from] = useState(f.de ?? ""),
    [ate, to] = useState(f.ate ?? "");
  const [sector, choose] = useState(f.setor ?? ""),
    [specialty, set] = useState(f.especialidade ?? "");
  const [mine, toggle] = useState(f.meus === "1");
  const section = path.split("/")[0],
    crew = section === "equipes";
  const d = new Date(s.serverAt);
  const key = (offset = 0) =>
    dateKey(new Date(d.valueOf() + offset * 86400000));
  const presets = [
    ["Todo o período", "", ""],
    ["Hoje", key(), key()],
    ...(schedule.has(section)
      ? [
          ["Amanhã", key(1), key(1)],
          ["Próximos 7 dias", key(), key(6)],
        ]
      : [
          ["Ontem", key(-1), key(-1)],
          ["Últimos 7 dias", key(-6), key()],
        ]),
  ];
  const invalid = !!de && !!ate && ate < de;
  return (
    <form
      className="if-scope-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (invalid) return;
        s.navigate(
          address(path, {
            ...f,
            de,
            ate,
            setor: sector.trim(),
            meus: crew && mine ? "1" : undefined,
            especialidade: crew ? specialty : undefined,
          }),
        );
        close();
      }}
    >
      <fieldset>
        <legend>
          <CalendarRange size={18} />
          {crew
            ? "Período dos turnos"
            : section === "demandas"
              ? "Data de abertura"
              : "Período"}
        </legend>
        <div className="if-range-options">
          {presets.map(([label, left, right]) => (
            <button
              type="button"
              key={label}
              aria-pressed={left === de && right === ate}
              onClick={() => {
                from(left);
                to(right);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="if-range-pair">
          <label>
            De
            <input
              type="date"
              name="de"
              value={de}
              onChange={(e) => from(e.target.value)}
            />
          </label>
          <label>
            Até
            <input
              type="date"
              name="ate"
              value={ate}
              aria-invalid={invalid}
              onChange={(e) => to(e.target.value)}
            />
          </label>
        </div>
        {invalid && (
          <small role="alert" className="if-negative">
            A data final deve ser igual ou posterior à inicial.
          </small>
        )}
      </fieldset>
      <label className="if-scope-area">
        <span>
          <MapPin size={18} />
          {crew ? "Setor do atendimento atual" : "Setor"}
        </span>
        <input
          name="setor"
          value={sector}
          placeholder="Todos os setores"
          autoComplete="off"
          list={list}
          maxLength={120}
          onChange={(e) => choose(e.target.value)}
        />
        <datalist id={list}>
          {area.value?.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        {area.error && (
          <small>Não foi possível carregar as sugestões. Digite o setor.</small>
        )}
      </label>
      {crew && (
        <fieldset>
          <legend>
            <UsersRound size={18} />
            Escala
          </legend>
          <div className="if-crew-options">
            <select
              name="especialidade"
              aria-label="Especialidade"
              value={specialty}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">Todas as especialidades</option>
              {Object.entries(specialties).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={mine}
                onChange={(e) => toggle(e.target.checked)}
              />
              Meus turnos
            </label>
          </div>
        </fieldset>
      )}
      <div className="if-scope-buttons">
        <button
          type="button"
          className="if-text"
          onClick={() => {
            s.navigate(clear);
            close();
          }}
        >
          <RotateCcw size={16} />
          Limpar filtros
        </button>
        <button type="submit" className="if-primary" disabled={invalid}>
          <Check size={18} />
          Aplicar filtros
        </button>
      </div>
    </form>
  );
}

export default function ScopeTools({
  path,
  count,
  clear,
}: {
  path: string;
  count: number;
  clear: string;
}) {
  const [open, change] = useState(false);
  return (
    <div className="if-inline if-tools">
      <Modal
        title={path === "equipes" ? "Filtrar equipes" : "Período e setor"}
        open={open}
        onOpenChange={change}
        trigger={
          <button
            type="button"
            data-active={count > 0}
            className="if-filter"
            aria-label={
              count > 0
                ? `Filtros de período e setor, ${count} ${count === 1 ? "ativo" : "ativos"}`
                : "Filtros de período e setor"
            }
          >
            <Tune />
            <span className="if-desktop">Filtros</span>
            {count > 0 && <b aria-hidden="true" data-count={count} />}
          </button>
        }
      >
        {open && (
          <DatesAndArea path={path} close={() => change(false)} clear={clear} />
        )}
      </Modal>
    </div>
  );
}
