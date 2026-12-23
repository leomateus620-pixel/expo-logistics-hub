import {
  ArrowRight,
  Cable,
  FileCheck2,
  Gauge,
  MapPinned,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { mapPath, number } from "../domain";
import { useScope } from "../scope";
import type { EnergyPage } from "./model";
import { countOf } from "./energyView";

// Linework of a transformer on a pole at the edge of a pavilion. Decorative,
// independent of the technical map and its surveyed equipment positions.
export function PowerLines() {
  return (
    <svg
      viewBox="0 0 164 132"
      aria-hidden
      className="if-e-lines"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="120" cy="54" r="29" fill="#ffd575" />
      <path
        stroke="#78b3da"
        opacity=".5"
        d="M46 21h23m-7-5h16m45-12h26m-11 6h18m-95 37h19m-29 4h17M27 76h23m-5 5h14"
      />
      <path
        stroke="#d7ebff"
        strokeWidth="1.15"
        d="M1 30 Q65 47 92 4Q124 30 167 21M3 36Q65 48 82 18Q115 46 165 38M0 41Q72 61 102 14Q128 33 165 31"
      />
      <path d="M22 102l44-23 15 8 34-20 52 25v42H22z" fill="#183f64" />
      <g stroke="#8cbada" strokeWidth="1.1">
        <path d="M3 113l63-34 19 10m-55 22 36-19 12 6m-12-19v13M13 120l102-53 59 27M68 101l47-25 51 24m-51-33v9m-48 26v20l48-8 49 7m-49-45v39m6-35v35m10-30v31m10-26v28m10-23v24m9-19v21" />
        <path d="M25 127l90-14 54 8m-94-12v10m9-15v14m9-19v18m10-23v22" />
      </g>
      <g stroke="#daeaff" strokeWidth="1.4">
        <path d="M89 127l2-120h3l2 120z" fill="#17395e" />
        <path d="M77 23l32-6m-32 9 32-6m-32 6v-3m32-6v3M80 26l10 11m5-1 10-15M79 56l29-4M79 59l29-4" />
        <g stroke="#ffd277">
          <path d="M81 22v-5m-2 3 4-1m9-11V3m-2 2h4m9 12v-5m-2 2 4-1M85 39v-7m-3 3 6-1m9 4v-7m-3 3 6-2" />
        </g>
        <path d="M82 39l22-4v18l-22 3z" fill="#1a4c78" />
        <path d="M85 42v10m4-11v10m4-10v10m4-11v10m4-11v10M80 59l9 7m7-1 9-10" />
      </g>
      <path
        stroke="#ffda82"
        strokeWidth="1.5"
        d="M80 38l25-4M104 55l6 13-7 9v32M46 129l69-10 49 6"
      />
    </svg>
  );
}

type SummaryItem = {
  title: string;
  icon: LucideIcon;
  value: number;
  denominator: number;
  unit: string;
  state: string;
  cta: string;
  alt?: string;
};
export function EnergyOverview({
  data: d,
  state,
  filter,
}: {
  data: EnergyPage;
  state?: string;
  filter: (value?: string) => void;
}) {
  const s = useScope();
  const missing = d.eligible - d.complete,
    unapproved = d.entries - d.approved,
    toFit = d.required - d.installed;
  const items: SummaryItem[] = [
    {
      title: "Declarações",
      icon: FileCheck2,
      value: d.complete,
      denominator: d.eligible,
      unit: d.eligible === 1 ? "completa" : "completas",
      state: missing ? "undeclared" : "complete",
      cta: missing
        ? countOf(missing, "pendente", "pendentes")
        : "Ver declarações",
    },
    {
      title: "Entradas",
      icon: Cable,
      value: d.approved,
      denominator: d.entries,
      unit: d.entries === 1 ? "aprovada" : "aprovadas",
      state: d.plans_missing ? "plan" : unapproved ? "analysis" : "entries",
      cta: d.plans_missing
        ? countOf(d.plans_missing, "ponto sem plano", "pontos sem plano")
        : unapproved
          ? number(unapproved) + " em análise"
          : "Ver entradas",
      alt: "planejadas",
    },
    {
      title: "Medidores",
      icon: Gauge,
      value: d.installed,
      denominator: d.required,
      unit: d.required === 1 ? "instalado" : "instalados",
      state: toFit ? "missing" : "metered",
      cta: toFit
        ? number(toFit) + " a instalar"
        : d.required
          ? "Ver instalações"
          : "Ver medidores",
      alt: "instalados",
    },
  ];
  return (
    <section className="if-e-overview" aria-label="Preparação elétrica">
      <div className="if-e-scene">
        <PowerLines />
        <span>Pontos</span>
        <strong>{number(d.eligible)}</strong>
        <Link
          className="if-btn"
          to={s.href(mapPath, { origem: "energia", estado: s.filters.estado })}
        >
          <MapPinned size={16} />
          Ver mapa
        </Link>
      </div>
      {items.map(({ icon: Icon, ...item }) => {
        const active = state === item.state;
        const pool =
          item.state === "metered" &&
          !d.required &&
          s.can("technical", "coord", "stock", "audit");
        const target = pool ? "meters" : item.state;
        const unavailable =
          (!pool && !d.required && item.state === "metered") ||
          (!d.entries && item.state === "entries");
        const label = unavailable ? "Aguardando plano" : item.cta;
        const body = (
          <>
            <span>
              <Icon size={19} />
              {item.title}
            </span>
            <div>
              <strong>{number(item.value)}</strong>
              {item.denominator > 0 ? (
                <small>
                  de {number(item.denominator)} {item.unit}
                </small>
              ) : (
                <small>{item.alt || item.unit}</small>
              )}
            </div>
            <footer>
              {label}
              {!unavailable && <ArrowRight size={16} />}
            </footer>
          </>
        );
        return unavailable ? (
          <div key={item.title} className="if-e-metric">
            {body}
          </div>
        ) : (
          <button
            type="button"
            className="if-e-metric"
            key={item.title}
            aria-pressed={pool ? undefined : active}
            onClick={() => filter(active ? undefined : target)}
          >
            {body}
          </button>
        );
      })}
    </section>
  );
}
