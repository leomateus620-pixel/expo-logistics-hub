import { useState } from 'react';
import { Table2, ChevronDown } from 'lucide-react';
import { HOUR, clock, date, display, total, type Bar } from './series';

export function RainChart({
  bars,
  source,
  updated,
  measured = false,
  compare,
}: {
  bars: Bar[];
  source: string;
  updated: string;
  measured?: boolean;
  compare?: Bar[];
}) {
  const [selected, setSelected] = useState(0);
  const row = bars[Math.min(selected, bars.length - 1)];
  const byStart = new Map(compare?.map((h) => [h.start, h.mm]));
  const max = Math.max(1, ...bars.map((h) => h.mm ?? 0));
  if (!row) return <p>Sem intervalos neste período.</p>;
  const interval = (b: Bar) => date(b.start) + ' · ' + clock(b.start) + '–' + clock(b.start + HOUR);
  return (
    <section className="pw-rain">
      <div className="pw-metric">
        <span>{measured ? 'Chuva registrada' : 'Precipitação prevista'}</span>
        <strong>{display(total(bars), ' mm')}</strong>
      </div>
      <small>
        {bars.filter((b) => b.mm !== null).length} de {bars.length} intervalos com volume ·{' '}
        {measured ? 'pluviômetro' : 'equivalente líquido'}
      </small>
      <div className="pw-chart" aria-label="Volume por intervalo em milímetros">
        {bars.map((h, i) => (
          <button
            key={h.start}
            type="button"
            aria-label={interval(h) + ', ' + (h.mm === null ? 'sem leitura' : display(h.mm, ' mm'))}
            aria-pressed={h === row}
            onFocus={() => setSelected(i)}
            onClick={() => setSelected(i)}
            onKeyDown={(e) => {
              const delta = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
              if (delta) {
                e.preventDefault();
                (
                  e.currentTarget.parentElement?.children[
                    Math.max(0, Math.min(bars.length - 1, i + delta))
                  ] as HTMLElement
                )?.focus();
              }
            }}
          >
            <i
              data-gap={h.mm === null}
              style={{ height: h.mm === null ? '100%' : Math.max(2, (h.mm / max) * 100) + '%' }}
            />
          </button>
        ))}
      </div>
      <div className="pw-axis">
        <span>{clock(bars[0].start)}</span>
        <span>{clock(bars[bars.length - 1].start + HOUR)}</span>
      </div>
      <div className="pw-detail" aria-live="polite">
        <b>{interval(row)}</b>
        <span>
          {row.mm === null ? 'Volume sem dado' : display(row.mm, ' mm')}
          {!measured && ' · Chance ' + display(row.chance, '%')}
        </span>
        {compare && <span>Outra rodada · {display(byStart.get(row.start), ' mm')}</span>}
        <small>
          {source} · {updated}
        </small>
      </div>
      <details>
        <summary>
          <Table2 size={15} />
          Tabela de horários <ChevronDown size={15} />
        </summary>
        <table>
          <thead>
            <tr>
              <th>Intervalo</th>
              <th>mm</th>
              {!measured && <th>Chance</th>}
              {compare && <th>Outra rodada (mm)</th>}
            </tr>
          </thead>
          <tbody>
            {bars.map((h) => (
              <tr key={h.start}>
                <th>{interval(h)}</th>
                <td>{display(h.mm, '')}</td>
                {!measured && <td>{display(h.chance, '%')}</td>}
                {compare && <td>{display(byStart.get(h.start), '')}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
