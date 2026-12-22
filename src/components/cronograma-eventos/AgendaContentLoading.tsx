import { AgendaCalendarArt } from "./AgendaCalendarArt";
import type { CronogramaView } from "./types";

type View = CronogramaView | "workspace";

export function AgendaContentLoading({
  view,
  label,
}: {
  view: View;
  label: string;
}) {
  const cells =
    view === "calendar"
      ? 35
      : view === "overview"
        ? 6
        : view === "workspace"
          ? 2
          : 0;
  return (
    <div
      className="agenda-loading"
      data-wait={view === "workspace" ? "workspace" : "events"}
    >
      <div className="agenda-loading__caption">
        <AgendaCalendarArt />
        <p role="status" aria-live="polite" aria-atomic="true">
          {label}
        </p>
      </div>
      <div className="agenda-loading__shape" data-shape={view} aria-busy="true">
        {cells
          ? Array.from({ length: cells }, (_, index) => <i key={index} />)
          : [0, 1, 2].map((index) => (
              <div className="agenda-loading__item" key={index}>
                <i />
                <i />
                <i />
              </div>
            ))}
      </div>
    </div>
  );
}
