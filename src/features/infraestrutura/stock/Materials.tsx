import { lazy, Suspense } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarClock,
  ClipboardCheck,
  HandCoins,
  PackageOpen,
  ShoppingCart,
  Truck,
  Warehouse,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import { type Page } from "../domain";
import { PageHeader, Empty, Fold, Loading, Panel, Resource } from "../ui";
import { Scan } from "./Labels";
import { StockReturn } from "./parts";
import { qty, statuses, type Item, type Summary } from "./model";
import "./stock.css";

const Stock = lazy(() =>
  import("./Inventory").then((m) => ({ default: m.Stock })),
);
const Addresses = lazy(() =>
  import("./Inventory").then((m) => ({ default: m.Addresses })),
);
const Assets = lazy(() =>
  import("./Inventory").then((m) => ({ default: m.Assets })),
);
const Counts = lazy(() =>
  import("./Inventory").then((m) => ({ default: m.Counts })),
);
const Movements = lazy(() =>
  import("./Moves").then((m) => ({ default: m.Movements })),
);
const Requests = lazy(() =>
  import("./Purchases").then((m) => ({ default: m.Requests })),
);
const Orders = lazy(() =>
  import("./Purchases").then((m) => ({ default: m.Orders })),
);
const Forecast = lazy(() => import("./Forecast"));
const Loans = lazy(() => import("./Loans"));
const Collection = lazy(() => import("./Collection"));

const sections = [
  { key: "stock", label: "Estoque", icon: Warehouse },
  { key: "requests", label: "Compras", icon: ShoppingCart },
  { key: "loans", label: "Empréstimos", icon: HandCoins },
  { key: "collection", label: "Recolhimento", icon: Truck },
] as const;
const entries = [
  { key: "stock", group: "stock", label: "Saldos", screen: Stock },
  { key: "depots", group: "stock", label: "Depósitos", screen: Addresses },
  { key: "assets", group: "stock", label: "Patrimônios", screen: Assets },
  {
    key: "counts",
    group: "stock",
    label: "Inventário",
    screen: Counts,
    roles: ["stock", "adjust", "coord", "audit"],
  },
  {
    key: "movements",
    group: "stock",
    label: "Movimentações",
    screen: Movements,
  },
  {
    key: "requests",
    group: "requests",
    label: "Requisições",
    screen: Requests,
  },
  {
    key: "orders",
    group: "requests",
    label: "Pedidos e entregas",
    screen: Orders,
    roles: ["coord", "stock", "cost", "audit"],
  },
  {
    key: "forecast",
    group: "requests",
    label: "Simular compra",
    screen: Forecast,
    roles: ["stock", "coord", "cost", "audit"],
  },
  {
    key: "loans",
    group: "loans",
    label: "Empréstimos",
    screen: Loans,
    roles: ["stock", "audit"],
  },
  {
    key: "collection",
    group: "collection",
    label: "Recolhimento",
    screen: Collection,
    roles: ["stock", "coord", "audit"],
  },
];
const rights = ["stock", "adjust", "coord", "cost", "technical", "audit"];
const indicators = [
  { label: "Falta suprir", key: "pending", state: "short", icon: Boxes },
  {
    label: "Fora do depósito",
    key: "field",
    state: "field",
    icon: PackageOpen,
  },
  {
    label: "Devolução vencida",
    key: "overdue",
    state: "overdue",
    icon: CalendarClock,
  },
  {
    label: "Contagem incompleta",
    key: "unreviewed",
    state: "uncounted",
    icon: ClipboardCheck,
  },
] as const;
function SummaryLinks({ summary: x }: { summary: Summary }) {
  const s = useScope();
  return (
    <div className="if-front-counts if-stock-numbers">
      {indicators.map((k) => (
        <Link
          key={k.state}
          to={s.href("materiais", { estado: k.state })}
          aria-current={s.filters.estado === k.state ? "page" : undefined}
        >
          <span>
            <k.icon size={17} />
            {k.label}
          </span>
          <b>{x[k.key]}</b>
          <ArrowUpRight size={16} />
        </Link>
      ))}
    </div>
  );
}
export function ResourceOverview() {
  const s = useScope(),
    allowed = s.can(...rights);
  const totals = useRead<Summary>("stock_summary", s.period, allowed);
  const shortage = useRead<Page<Item>>(
    "stock",
    { ...s.period, state: "short", limit: 6 },
    allowed,
  );
  if (!allowed) return null;
  return (
    <Resource query={totals}>
      {(x) => (
        <>
          <SummaryLinks summary={x} />
          <div className="if-split">
            <Panel
              title="Materiais a suprir"
              icon={Boxes}
              aside={
                <Link
                  className="if-text"
                  to={s.href("materiais", { estado: "short" })}
                >
                  Ver todos ({x.pending}) <ArrowRight size={16} />
                </Link>
              }
            >
              <Resource query={shortage}>
                {(list) =>
                  list.total ? (
                    <div className="if-rows">
                      {list.rows.map((item) => (
                        <Link
                          key={item.id}
                          className="if-row"
                          to={s.href("materiais", {
                            estado: "short",
                            tipo: "material",
                            id: item.id,
                          })}
                        >
                          <div>
                            <strong>
                              {item.code} · {item.label}
                            </strong>
                            <small>{item.specification}</small>
                          </div>
                          <b>{qty(item.needed, item.unit)}</b>
                          <ArrowUpRight size={16} />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      title={
                        x.by_unit.length
                          ? "Sem necessidades em aberto"
                          : "Sem materiais cadastrados"
                      }
                      action={
                        <Link className="if-btn" to={s.href("materiais")}>
                          Abrir materiais
                        </Link>
                      }
                    />
                  )
                }
              </Resource>
            </Panel>
            <Panel title="Estoque por unidade" icon={Warehouse}>
              {x.by_unit.length ? (
                x.by_unit.map((g) => (
                  <div className="if-stock-event if-stack" key={g.unit}>
                    <dl className="if-ledger">
                      <div>
                        <dt>Livre</dt>
                        <dd>{qty(g.free, g.unit)}</dd>
                      </div>
                      <div>
                        <dt>Reservado</dt>
                        <dd>{qty(g.reserved, g.unit)}</dd>
                      </div>
                    </dl>
                    <small>
                      {qty(g.physical, g.unit)} aptos ·{" "}
                      {qty(g.collected, g.unit)} recolhidos
                    </small>
                  </div>
                ))
              ) : (
                <Empty title="Sem variantes nesta seleção" />
              )}
              <Link className="if-btn" to={s.href("materiais")}>
                Conferir materiais
              </Link>
            </Panel>
          </div>
        </>
      )}
    </Resource>
  );
}
function StockMetrics() {
  const s = useScope(),
    summary = useRead<Summary>("stock_summary", s.period);
  return (
    <Resource query={summary}>
      {(data) => (
        <Fold title="Pendências por variante" icon={Boxes}>
          <SummaryLinks summary={data} />
        </Fold>
      )}
    </Resource>
  );
}
function Context({ active }: { active: string }) {
  const s = useScope(),
    f = s.filters;
  if (f.tipo === "obra" && f.id)
    return <StockReturn path={s.href("obras/" + f.id)} label="Voltar à obra" />;
  if (f.tipo === "demanda" && f.id)
    return (
      <StockReturn path={s.href("demandas/" + f.id)} label="Voltar à demanda" />
    );
  if (f.tipo === "ativo" && f.id && active !== "assets")
    return (
      <StockReturn
        path={s.href("materiais", { estado: "assets", tipo: f.tipo, id: f.id })}
        label="Voltar ao patrimônio"
      />
    );
  if (f.tipo === "material" && f.id && active !== "stock")
    return (
      <StockReturn
        path={s.href("materiais", { tipo: f.tipo, id: f.id })}
        label="Voltar ao material"
      />
    );
  if (f.origem === "fornecedores")
    return (
      <StockReturn
        path={s.href("fornecedores")}
        label="Voltar a fornecedores"
      />
    );
  return null;
}
export default function Materials({ id }: { id?: string }) {
  const s = useScope(),
    f = s.filters;
  if (!s.can(...rights))
    return (
      <>
        {!id && <PageHeader title="Materiais e inventário" />}
        <Empty title="Estoque de acesso restrito">
          Confira suas permissões com a coordenação.
        </Empty>
      </>
    );
  if (id)
    return (
      <Suspense fallback={<Loading />}>
        <Loans id={id} />
      </Suspense>
    );
  const current = Object.hasOwn(statuses, f.estado || "")
    ? "stock"
    : f.estado || (f.tipo === "ativo" ? "assets" : "stock");
  const choices = entries.filter((x) => !x.roles || s.can(...x.roles));
  const active = choices.find((x) => x.key === current);
  if (!active)
    return (
      <>
        <PageHeader title="Materiais e inventário" />
        <Empty
          title="Consulta indisponível"
          action={
            <Link className="if-btn" to={s.href("materiais")}>
              Abrir estoque
            </Link>
          }
        >
          Confira o endereço ou as permissões da edição.
        </Empty>
      </>
    );
  const Screen = active.screen,
    more = choices.filter((x) => x.group === active.group);
  const select = (key: string) => {
    const source =
      ["obra", "demanda"].includes(f.tipo || "") &&
      ["requests", "orders", "loans", "collection", "movements"].includes(key);
    s.update({
      estado: key,
      id: source ? f.id : undefined,
      tipo: source ? f.tipo : undefined,
      origem: source ? f.origem : undefined,
    });
  };
  return (
    <>
      <PageHeader
        title="Materiais e inventário"
        styleName="if-store-header"
        search={
          <div
            className="if-tabs if-store-tabs"
            role="group"
            aria-label="Área de materiais"
          >
            {sections
              .filter((x) => choices.some((y) => y.key === x.key))
              .map((x) => (
                <button
                  key={x.key}
                  type="button"
                  aria-pressed={x.key === active.group}
                  onClick={() => select(x.key)}
                >
                  <x.icon size={17} />
                  {x.label}
                </button>
              ))}
          </div>
        }
      >
        <Scan />
      </PageHeader>
      <div className="if-stock-switch">
        <select
          aria-label="Área de materiais"
          value={active.group}
          onChange={(e) => select(e.target.value)}
        >
          {sections
            .filter((x) => choices.some((y) => y.key === x.key))
            .map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
        </select>
        {more.length > 1 && (
          <select
            aria-label="Consulta"
            value={active.key}
            onChange={(e) => select(e.target.value)}
          >
            {more.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {more.length > 1 && (
        <div
          className="if-stock-options"
          role="group"
          aria-label="Consultas de materiais"
        >
          {more.map((x) => (
            <button
              key={x.key}
              type="button"
              aria-pressed={x.key === active.key}
              onClick={() => select(x.key)}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}
      <Context active={active.key} />
      <Suspense fallback={<Loading />}>
        <Screen key={[active.key, f.id, f.setor, f.de, f.ate].join("/")} />
      </Suspense>
      {current === "stock" && !f.id && <StockMetrics />}
    </>
  );
}
