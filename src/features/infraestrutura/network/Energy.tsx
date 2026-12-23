import { NetworkFinder } from "./HydroControls";
import {
  ChartNoAxesCombined,
  Gauge,
  PlugZap,
  Store,
  UtilityPole,
} from "lucide-react";
import { useScope } from "../scope";
import { Finder } from "../Finder";
import { PageHeader } from "../ui";
import { PointPage, DeclarationPage } from "./Point";
import { MeterPool } from "./EnergyMeters";
import { Editor, NetworkPage, SourcePage } from "./Networks";
import { Catalog } from "./HydroCatalog";
import { NewReading, Readings } from "./HydroReadings";
import { useNetworkView } from "./HydroView";
import { NewPoint } from "./EnergyAccess";
import { EnergySelect, Sites } from "./EnergySites";
import { useEnergyView, type ListTab } from "./energyView";
import { FoodPoints } from "./FoodPoints";
import "./network.css";
import "./energy.css";

const sections = {
  sites: { title: "Pontos", icon: PlugZap },
  food: { title: "Alimentação", icon: Store },
  meters: { title: "Medidores", icon: Gauge },
  net: { title: "Rede elétrica", icon: UtilityPole },
  readings: { title: "Leituras do parque", icon: ChartNoAxesCombined },
};
const search = {
  sites: {
    label: "Buscar ponto, setor ou código",
    placeholder: "Ponto, setor ou código",
    compact: "Buscar ponto",
  },
  food: {
    label: "Buscar ponto de alimentação ou estrutura",
    placeholder: "Código, ponto ou estrutura",
    compact: "Buscar banca",
  },
  meters: {
    label: "Buscar medidor por série, tipo ou patrimônio",
    placeholder: "Série, tipo ou patrimônio",
    compact: "Buscar medidor",
  },
};
type Tab = keyof typeof sections;
function Workspace({ tab, available }: { tab: Tab; available: Tab[] }) {
  const s = useScope(),
    list = Object.hasOwn(search, tab) ? (tab as ListTab) : undefined;
  const view = useEnergyView(list ?? "sites"),
    network = useNetworkView(tab === "readings" ? "readings" : "power"),
    Selected = sections[tab].icon;
  function switchTo(key: string) {
    if (key === tab) return;
    if (tab === "sites") view.journey.state = s.filters.estado;
    s.update({
      estado: key === "sites" ? view.journey.state : key,
      id: undefined,
      tipo: undefined,
      origem: undefined,
    });
  }
  return (
    <>
      <PageHeader
        title="Energia e pontos"
        styleName={list ? "if-e-head" : "if-e-head if-h-head"}
        search={
          list ? (
            <Finder
              {...search[list]}
              value={view.q}
              onChange={view.search}
              shortcut
            />
          ) : (
            <NetworkFinder view={network} />
          )
        }
      >
        {s.can("technical") &&
          (tab === "sites" ? (
            <NewPoint />
          ) : tab === "net" ? (
            <Editor power />
          ) : tab === "readings" ? (
            <NewReading />
          ) : null)}
      </PageHeader>
      <nav className="if-e-nav" aria-label="Áreas de energia">
        {available.map((k) => {
          const { title, icon: Icon } = sections[k];
          return (
            <button
              type="button"
              key={k}
              aria-pressed={k === tab}
              onClick={() => switchTo(k)}
            >
              <Icon size={18} />
              {title}
            </button>
          );
        })}
        <EnergySelect
          icon={<Selected size={19} />}
          label="Área de energia"
          options={Object.fromEntries(
            available.map((k) => [k, sections[k].title]),
          )}
          value={tab}
          change={switchTo}
        />
      </nav>
      {tab === "food" ? (
        <FoodPoints view={view} />
      ) : tab === "meters" ? (
        <MeterPool view={view} />
      ) : tab === "net" ? (
        <Catalog view={network} power />
      ) : tab === "readings" ? (
        <Readings view={network} />
      ) : (
        <Sites view={view} switchTo={switchTo} />
      )}
    </>
  );
}
export default function Energy({ id }: { id?: string }) {
  const s = useScope(),
    f = s.filters;
  if (id) return <DeclarationPage id={id} />;
  if (f.id && f.tipo === "rede") return <NetworkPage key={f.id} id={f.id} />;
  if (f.fonte && f.tipo === "planta")
    return <SourcePage key={f.fonte} code={f.fonte} power />;
  if (f.id && (f.tipo === "ponto" || f.tipo === "local"))
    return (
      <PointPage
        key={f.id}
        id={f.tipo === "ponto" ? f.id : undefined}
        location={f.tipo === "local" ? f.id : undefined}
      />
    );
  const available = (Object.keys(sections) as Tab[]).filter((k) =>
    k === "meters"
      ? s.can("stock", "coord", "audit", "technical")
      : k === "readings"
        ? s.can("technical", "coord", "audit")
        : true,
  );
  const tab = available.find((k) => k === f.estado) ?? "sites";
  return <Workspace key={tab} tab={tab} available={available} />;
}
