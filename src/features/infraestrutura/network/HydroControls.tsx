import { ChevronDown, type LucideIcon } from "lucide-react";
import { Finder } from "../Finder";
import type { NetworkView } from "./HydroView";
export function NetworkFinder({ view: v }: { view: NetworkView }) {
  const [label, placeholder, compact] =
    v.area === "risks"
      ? ["Buscar revisão pelo código do lote", "Código do lote", "Buscar lote"]
      : v.area === "readings"
        ? [
            "Buscar leitura por aparelho, circuito ou setor",
            "Aparelho, circuito ou setor",
            "Buscar leitura",
          ]
        : v.plan
          ? [
              "Buscar referência por nome, código ou lote",
              "Nome, código ou lote",
              "Buscar na planta",
            ]
          : [
              "Buscar equipamento por nome, setor ou código",
              "Nome, setor ou código",
              "Buscar ativo",
            ];
  return (
    <Finder
      value={v.q}
      onChange={v.search}
      label={label}
      placeholder={placeholder}
      compact={compact}
      shortcut
    />
  );
}
export function NetworkSelect({
  icon: Icon,
  label,
  options,
  value,
  change,
}: {
  icon: LucideIcon;
  label: string;
  options: Record<string, string>;
  value?: string;
  change: (value: string) => void;
}) {
  return (
    <label className="if-h-select">
      <Icon size={17} />
      <span>{options[value ?? ""]}</span>
      <ChevronDown size={16} />
      <select
        aria-label={label}
        value={value ?? ""}
        onChange={(e) => change(e.target.value)}
      >
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
