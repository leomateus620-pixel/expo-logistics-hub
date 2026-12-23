import { useDeferredValue } from "react";
import {
  Building2,
  ChevronDown,
  LocateFixed,
  MapPinOff,
  MapPinned,
  Store,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { mapPath, stamp, type Page } from "../domain";
import { useRead, useScope } from "../scope";
import { Empty, Pager, Resource } from "../ui";
import { CheckLot } from "./EnergyAccess";
import { EnergySelect } from "./EnergySites";
import {
  countOf,
  useEnergyReturn,
  useLastPage,
  type EnergyView,
} from "./energyView";
import type { Food } from "./model";

const locations = {
  "": "Todas as localizações",
  unlocated: "Localização a conferir",
  structure: "Âncora da estrutura",
  marker: "Marcador individual",
};
const limit = 100;

function group(rows: Food[]) {
  const groups = new Map<string, Food[]>();
  for (const point of rows) {
    const key = point.structure_id ?? "isolated";
    const children = groups.get(key) ?? [];
    children.push(point);
    groups.set(key, children);
  }
  return Array.from(groups);
}
function Child({ point: p, view }: { point: Food; view: EnergyView }) {
  const s = useScope();
  const Icon =
    p.anchor === "unlocated"
      ? MapPinOff
      : p.anchor === "structure"
        ? Building2
        : LocateFixed;
  const label =
    p.anchor === "marker"
      ? p.source_precision || locations.marker
      : locations[p.anchor];
  return (
    <article className="if-e-food-point" id={"if-energy-" + p.id} tabIndex={-1}>
      <span className="if-e-symbol">
        <Store size={21} />
      </span>
      <div>
        <h3>{p.code}</h3>
        <small>
          {[p.label, p.physical_reference].filter(Boolean).join(" · ")}
        </small>
      </div>
      <span data-missing={p.anchor === "unlocated"}>
        <Icon size={16} />
        {label}
      </span>
      <footer>
        {p.anchor_id && (
          <Link
            className="if-btn if-e-map"
            onClick={() => view.restore(p.id)}
            to={s.href(mapPath, {
              id: p.id,
              tipo: "ponto",
              origem: "energia",
              estado: "food",
            })}
          >
            <MapPinned size={17} />
            Mapa
          </Link>
        )}
        <CheckLot id={p.id} onFinish={() => view.restore(p.id)} />
      </footer>
    </article>
  );
}

export function FoodPoints({ view: v }: { view: EnergyView }) {
  const q = useDeferredValue(v.q.trim());
  const result = useRead<Page<Food>>("food", {
    limit,
    offset: v.offset,
    q: q || undefined,
    anchor: v.anchor || undefined,
  });
  useEnergyReturn(v, !!result.value);
  useLastPage(v, result.value?.total, limit);
  return (
    <>
      <div className="if-e-result-head">
        <h2 id="if-energy-results" tabIndex={-1}>
          Pontos de alimentação
        </h2>
        <EnergySelect
          label="Localização"
          options={locations}
          value={v.anchor}
          change={(anchor) => v.update({ anchor, offset: 0 })}
        />
      </div>
      <Resource query={result}>
        {(data) =>
          data.total ? (
            <>
              <div className="if-section if-e-provenance">
                <strong>{countOf(data.total, "ponto", "pontos")}</strong>
                <small>Gastronomia · {stamp(data.rows[0]?.read_at)}</small>
              </div>
              {group(data.rows).map(([id, rows]) => {
                const first = rows[0];
                const name =
                  first.structure_name ||
                  first.structure_code ||
                  (first.structure_id
                    ? "Estrutura a conferir"
                    : "Pontos sem estrutura vinculada");
                return (
                  <details className="if-e-food if-fold" key={id} open>
                    <summary>
                      <Building2 size={20} />
                      <span>{name}</span>
                      <b>
                        {countOf(rows.length, "ponto", "pontos")}
                        {data.total > limit ? " nesta página" : ""}
                      </b>
                      <ChevronDown className="if-drop" size={18} />
                    </summary>
                    {rows.some((x) => x.anchor === "structure") && (
                      <p>
                        O mapa indica a estrutura compartilhada. Confira a
                        posição de cada banca no local.
                      </p>
                    )}
                    {rows.map((x) => (
                      <Child key={x.id} point={x} view={v} />
                    ))}
                  </details>
                );
              })}
              <Pager
                total={data.total}
                limit={limit}
                offset={v.offset}
                set={v.page}
              />
            </>
          ) : (
            <Empty
              title={
                q || v.anchor
                  ? "Nenhum resultado neste filtro"
                  : "Nenhum ponto localizado na fonte atual"
              }
              action={
                q || v.anchor ? (
                  <button
                    onClick={() => v.update({ anchor: "", q: "", offset: 0 })}
                  >
                    Limpar filtros
                  </button>
                ) : null
              }
            />
          )
        }
      </Resource>
    </>
  );
}
