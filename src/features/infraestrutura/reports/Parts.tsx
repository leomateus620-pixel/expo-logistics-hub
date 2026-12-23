import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  type LucideIcon,
} from "lucide-react";
import { number } from "../domain";
import { useScope } from "../scope";
import { Empty, Modal } from "../ui";
import { activeFilters, type Open, type Slice } from "./model";

export function Panel({
  title,
  icon: Icon,
  action,
  children,
  className = "",
}: {
  title: string;
  icon: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"ir-panel " + className}>
      <header>
        <h2>
          <Icon size={19} />
          {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function More({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ir-more" onClick={onClick}>
      {children}
      <ArrowRight size={16} />
    </button>
  );
}
export function Explain({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const [open, set] = useState(false);
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={set}
      trigger={
        <button
          type="button"
          className="ir-info"
          aria-label={"Como ler " + title.toLowerCase()}
        >
          <CircleHelp size={18} />
        </button>
      }
    >
      <div className="ir-explanation">{children}</div>
    </Modal>
  );
}
export type Tile = {
  name: string;
  value: ReactNode;
  icon: LucideIcon;
  caption?: ReactNode;
  action: () => void;
  warning?: boolean;
  progress?: number | null;
};
export function Tiles({ items }: { items: Tile[] }) {
  return (
    <div className="ir-tiles">
      {items.map(
        ({ name, caption, progress, value, icon: Icon, warning, action }) => (
          <button
            type="button"
            key={name}
            onClick={action}
            className="ir-tile"
            data-warning={!!warning}
          >
            <span className="ir-tag">
              <Icon size={18} />
              {name}
              <ArrowUpRight size={16} />
            </span>
            <strong
              data-compact={typeof value === "string" && value.length >= 9}
            >
              {value}
            </strong>
            {progress != null && <Track value={progress} />}
            {caption && <small>{caption}</small>}
          </button>
        ),
      )}
    </div>
  );
}
export function Track({
  value,
  max = 100,
  muted = false,
}: {
  value: number;
  max?: number;
  muted?: boolean;
}) {
  return (
    <span aria-hidden="true" className="ir-track" data-muted={muted}>
      <i
        style={{
          width:
            Math.max(0, Math.min(100, max ? (100 * value) / max : 0)) + "%",
        }}
      />
    </span>
  );
}
export interface Entry extends Slice {
  name: string;
  value: ReactNode;
  caption?: ReactNode;
  alert?: boolean;
  bar?: number;
}
export function Entries({ items, open }: { items: Entry[]; open: Open }) {
  return (
    <div className="ir-list">
      {items.map(({ name, value, caption, alert, bar, section, ...x }) => (
        <button
          type="button"
          key={name}
          onClick={() => open(section, x)}
          data-alert={!!alert}
        >
          <span>
            {name}
            {caption && <small>{caption}</small>}
            {bar != null && <Track value={bar} />}
          </span>
          <strong>
            {typeof value === "number" ? number(value, 3) : value}
          </strong>
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  );
}
export function NoData({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const s = useScope(),
    filtered = activeFilters(s.filters);
  return (
    <Empty
      title={filtered ? "Nenhum resultado neste filtro" : title}
      action={
        filtered ? (
          <button
            type="button"
            onClick={() =>
              s.update({
                de: undefined,
                ate: undefined,
                setor: undefined,
                servico: undefined,
              })
            }
          >
            Limpar filtros
          </button>
        ) : (
          action
        )
      }
    >
      {children}
    </Empty>
  );
}
