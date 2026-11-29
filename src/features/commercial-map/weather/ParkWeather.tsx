import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  CloudSun,
  CloudRain,
  Cloud,
  Sun,
  X,
  Wind,
  Droplets,
  History,
  ChartColumn,
  Thermometer,
} from 'lucide-react';
import {
  Root as Popover,
  Content as PopoverContent,
  Trigger as PopoverTrigger,
  Portal,
} from '@radix-ui/react-popover';
import * as Dialog from '@radix-ui/react-dialog';
import { RainChart } from './RainChart';
import { useWeatherRead } from './weatherRead';
import { HOUR, clock, date, display, measuredDays, stamp, windowHours, type Run } from './series';
import './park-weather.css';

function condition(symbol: string | null | undefined) {
  if (!symbol) return { Icon: CloudSun, text: 'Condição sem dado' };
  if (/thunder/.test(symbol)) return { Icon: CloudRain, text: 'Trovoadas' };
  if (/sleet|snow/.test(symbol)) return { Icon: Cloud, text: 'Precipitação invernal' };
  if (/rain/.test(symbol)) return { Icon: CloudRain, text: 'Chuva prevista' };
  if (/clear/.test(symbol)) return { Icon: Sun, text: 'Céu limpo' };
  if (/partlycloudy|fair/.test(symbol)) return { Icon: CloudSun, text: 'Parcialmente nublado' };
  if (/fog/.test(symbol)) return { Icon: Cloud, text: 'Neblina' };
  return /cloudy/.test(symbol)
    ? { Icon: Cloud, text: 'Nublado' }
    : { Icon: CloudSun, text: 'Condição sem classificação' };
}
function Period({ n, set }: { n: number; set: (n: number) => void }) {
  return (
    <label>
      Período{' '}
      <select value={n} onChange={(e) => set(Number(e.target.value))}>
        {[6, 12, 24].map((x) => (
          <option key={x} value={x}>
            {x} horas
          </option>
        ))}
      </select>
    </label>
  );
}
function Forecast({ run, now, tab }: { run: Run; now: number; tab: string }) {
  const [period, setPeriod] = useState(12);
  const start = Math.floor(now / HOUR) * HOUR,
    hours = windowHours(run.hours, start, 24),
    current = run.hours.find((h) => h.start === start);
  const { Icon, text } = condition(current?.symbol);
  const peak = hours.reduce(
    (best, h) => (h.mm !== null && h.mm > (best?.mm ?? 0) ? h : best),
    undefined as (typeof hours)[number] | undefined,
  );
  return (
    <>
      {now - Date.parse(run.capturedAt) > 2 * HOUR && (
        <p role="status">Atualização atrasada · capturada em {stamp(run.capturedAt)}</p>
      )}
      {hours.some((h) => h.mm === null) && <p>Cobertura parcial de precipitação nas próximas 24 horas.</p>}
      {tab === 'Chuva' ? (
        <>
          <Period n={period} set={setPeriod} />
          <RainChart bars={hours.slice(0, period)} source={run.source} updated={stamp(run.sourceTime)} />
        </>
      ) : (
        <>
          <div className="pw-now">
            <div>
              <small>Previsão para agora</small>
              <strong>{display(current?.temp, '°C')}</strong>
              <b>{text}</b>
            </div>
            <Icon size={52} strokeWidth={1.6} />
          </div>
          <div className="pw-stats">
            {[
              [Thermometer, 'Sensação', display(current?.feels, '°C')],
              [Droplets, 'Umidade', display(current?.humidity, '%')],
              [Wind, 'Vento', display(current?.wind, ' m/s')],
              [Wind, 'Rajadas', display(current?.gust, ' m/s')],
            ].map(([I, label, v]) => {
              const Item = I as typeof Wind;
              return (
                <div key={String(label)}>
                  <Item size={15} />
                  <small>{String(label)}</small>
                  <b>{String(v)}</b>
                </div>
              );
            })}
          </div>
          <h3>Próximas 24 horas</h3>
          <div className="pw-hours">
            {hours.map((h) => {
              const item = run.hours.find((v) => v.start === h.start),
                c = condition(item?.symbol);
              return (
                <div key={h.start}>
                  <small>{clock(h.start)}</small>
                  <c.Icon aria-label={c.text} size={19} />
                  <b>{display(item?.temp, '°')}</b>
                  <small>{display(h.chance, '%')}</small>
                </div>
              );
            })}
          </div>
          {peak && (
            <p>
              Maior volume entre os intervalos disponíveis · {date(peak.start)}, {clock(peak.start)}–
              {clock(peak.start + HOUR)} ({display(peak.mm, ' mm')}).
            </p>
          )}
        </>
      )}
      <footer>
        Previsão adaptada de{' '}
        <a href="https://api.met.no/weatherapi/locationforecast/2.0/documentation">MET Norway</a> · ECMWF ·{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
        <br />
        Atualizada em {stamp(run.sourceTime)}
      </footer>
    </>
  );
}
function Archive({ owner }: { owner: string }) {
  const [mode, setMode] = useState('Previsões anteriores'),
    [at, setAt] = useState(''),
    [other, setOther] = useState(''),
    [end, setEnd] = useState(''),
    [picked, setPicked] = useState<number | null>(null);
  const forecasts = mode === 'Previsões anteriores';
  const list = useWeatherRead(owner, 'history', forecasts),
    selected = at || list.data?.[0],
    a = useWeatherRead(owner, 'run', forecasts && !!selected, selected),
    b = useWeatherRead(owner, 'run', forecasts && !!other, other);
  const rain = useWeatherRead(
    owner,
    'rain',
    !forecasts,
    end ? new Date(Math.min(Date.now(), Date.parse(end + 'T23:59:59-03:00'))).toISOString() : undefined,
  );
  const days = rain.data ? measuredDays(rain.data.rows, Date.parse(rain.data.through)) : [],
    day = days.find((d) => d.start === picked) ?? days.filter((d) => d.coverage === 24).at(-1) ?? days.at(-1);
  const last = rain.data?.rows.filter((r) => r.mm !== null).at(-1);
  return (
    <>
      <div className="pw-switch">
        {['Previsões anteriores', 'Chuva registrada'].map((m) => (
          <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
            {m}
          </button>
        ))}
      </div>
      {forecasts ? (
        list.isPending ? (
          <p>Consultando rodadas…</p>
        ) : list.isError ? (
          <p>Não foi possível consultar as rodadas.</p>
        ) : !list.data.length ? (
          <p>Ainda não há previsões arquivadas nos últimos sete dias.</p>
        ) : (
          <>
            <label>
              Rodada capturada em
              <select
                value={selected}
                onChange={(e) => {
                  setAt(e.target.value);
                  setOther('');
                }}
              >
                {list.data.map((s) => (
                  <option key={s} value={s}>
                    {stamp(s)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Comparar com
              <select value={other} onChange={(e) => setOther(e.target.value)}>
                <option value="">Uma rodada</option>
                {list.data
                  .filter((s) => s !== selected)
                  .map((s) => (
                    <option key={s} value={s}>
                      {stamp(s)}
                    </option>
                  ))}
              </select>
            </label>
            {a.data ? (
              <RainChart
                bars={windowHours(a.data.hours, Math.floor(Date.parse(a.data.capturedAt) / HOUR) * HOUR, 24)}
                source="MET Norway · ECMWF"
                updated={stamp(a.data.capturedAt)}
                compare={b.data?.hours}
              />
            ) : (
              <p>{a.isPending ? 'Carregando rodada…' : 'Rodada indisponível.'}</p>
            )}
            {other && !b.data && (
              <p>{b.isPending ? 'Carregando comparação…' : 'Rodada de comparação indisponível.'}</p>
            )}
          </>
        )
      ) : (
        <>
          <label>
            Sete dias até
            <input
              type="date"
              value={
                end ||
                (rain.data
                  ? new Date(Date.parse(rain.data.through) - 3 * HOUR).toISOString().slice(0, 10)
                  : '')
              }
              aria-label="Fim do período de chuva registrada"
              max={new Date(Date.now() - 3 * HOUR).toISOString().slice(0, 10)}
              min={new Date(Date.now() - 365 * 24 * HOUR).toISOString().slice(0, 10)}
              onChange={(e) => {
                if (e.target.validity.valid) {
                  setEnd(e.target.value);
                  setPicked(null);
                }
              }}
            />
          </label>

          {rain.isPending ? (
            <p>Lendo estação…</p>
          ) : rain.isError ? (
            <p>Consulta à estação indisponível.</p>
          ) : !last || !day ? (
            <p>Sem leitura da estação no período selecionado.</p>
          ) : (
            <>
              <section className="pw-daily-card">
                <h3>
                  Acumulado diário <small>mm por dia</small>
                </h3>
                <p className="pw-range">
                  {date(days[0].start)} a {date(days[6].start)} · Santa Rosa
                </p>
                <div className="pw-days">
                  {days.map((d) => (
                    <button
                      key={d.start}
                      type="button"
                      aria-label={
                        date(d.start) + ', ' + display(d.mm, ' mm') + ', ' + d.coverage + ' de 24 horas'
                      }
                      aria-pressed={day === d}
                      onClick={() => setPicked(d.start)}
                    >
                      <b>{display(d.mm, '')}</b>
                      <i
                        data-gap={d.mm === null}
                        style={{
                          height: Math.max(
                            2,
                            (58 * (d.mm ?? 0)) / Math.max(1, ...days.map((x) => x.mm ?? 0)),
                          ),
                        }}
                      />
                      <small>{date(d.start)}</small>
                    </button>
                  ))}
                </div>
                <div className="pw-station">
                  <Droplets size={19} />
                  <div>
                    <b>Estação Santa Rosa</b>
                    <small>INMET A810 · 2,6 km do parque</small>
                  </div>
                </div>
                <small>Última leitura · {stamp(last.endedAt)} · dado bruto</small>
              </section>
              <h3>Detalhe de {date(day.start)}</h3>
              <RainChart
                key={day.start}
                bars={day.hours}
                source="INMET · A810"
                updated={stamp(last.endedAt)}
                measured
              />
            </>
          )}
        </>
      )}
    </>
  );
}
function subscribeMobile(notify: () => void) {
  const q = window.matchMedia('(max-width:680px)');
  q.addEventListener('change', notify);
  return () => q.removeEventListener('change', notify);
}
export function ParkWeather({ owner }: { owner: string }) {
  const [open, setOpen] = useState(false),
    [tab, setTab] = useState('Tempo'),
    [now, setNow] = useState(Date.now);
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia('(max-width:680px)').matches,
    () => false,
  );
  const Root = mobile ? Dialog.Root : Popover,
    Trigger = mobile ? Dialog.Trigger : PopoverTrigger,
    Layer = mobile ? Dialog.Portal : Portal;
  const Content = mobile ? Dialog.Content : PopoverContent;
  const current = useWeatherRead(owner, 'current', open);
  useEffect(() => {
    if (!current.data) return;
    const cutoff = Math.min(
      Date.parse(current.data.capturedAt) + 8 * HOUR,
      Date.parse(current.data.sourceTime) + 24 * HOUR,
    );
    const next = Math.min(Math.floor(now / HOUR) * HOUR + HOUR, ...[cutoff].filter((v) => v > now));
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()) + 10);
    return () => clearTimeout(t);
  }, [current.data, now]);
  const run =
    current.data &&
    now - Date.parse(current.data.capturedAt) < 8 * HOUR &&
    now - Date.parse(current.data.sourceTime) < 24 * HOUR
      ? current.data
      : null;
  const latest = run?.hours.find((h) => h.start === Math.floor(now / HOUR) * HOUR),
    { Icon } = condition(latest?.symbol);
  return (
    <Root
      modal
      open={open}
      onOpenChange={(v) => {
        setNow(Date.now());
        setOpen(v);
      }}
    >
      <Trigger asChild>
        <button type="button" aria-label="Tempo no Parque" title="Tempo no Parque" className="pw-trigger">
          <Icon />
          {latest?.temp != null && now - Date.parse(run!.capturedAt) < 2 * HOUR && (
            <span>{Math.round(latest.temp)}°</span>
          )}
        </button>
      </Trigger>
      {mobile && (
        <Dialog.Portal>
          <Dialog.Overlay className="pw-scrim" />
        </Dialog.Portal>
      )}
      <Layer>
        <Content
          {...(mobile
            ? { 'aria-describedby': undefined }
            : { align: 'end' as const, sideOffset: 8, collisionPadding: 8 })}
          className="pw-panel"
          aria-label="Tempo no Parque"
          data-commercial-map-escape-priority="true"
        >
          <header>
            <svg className="pw-horizon" viewBox="0 0 180 72" aria-hidden="true">
              <g fill="none" stroke="currentColor">
                <path d="M28 54a35 35 0 0 1 70 0M35 54a28 28 0 0 1 56 0" />
                <path d="M0 58q40-16 82-6t98-12M0 65q44-15 90-5t90-13M0 72q45-15 98-4t82-13" />
              </g>
            </svg>
            <div>
              <small>PARQUE DE EXPOSIÇÕES</small>
              {mobile ? (
                <Dialog.Title asChild>
                  <h2>Tempo no Parque</h2>
                </Dialog.Title>
              ) : (
                <h2>Tempo no Parque</h2>
              )}
            </div>
            <button type="button" aria-label="Fechar Tempo no Parque" onClick={() => setOpen(false)}>
              <X size={19} />
            </button>
          </header>
          <nav aria-label="Consultas meteorológicas">
            {(['Tempo', 'Chuva', 'Histórico'] as const).map((name, i) => {
              const Item = [CloudSun, ChartColumn, History][i];
              return (
                <button type="button" key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                  <Item size={16} />
                  {name}
                </button>
              );
            })}
          </nav>
          <div className="pw-body">
            {tab === 'Histórico' ? (
              <Archive owner={owner} />
            ) : current.isPending ? (
              <p role="status">Consultando o tempo no parque…</p>
            ) : run ? (
              <Forecast run={run} now={now} tab={tab} />
            ) : (
              <p role="status">
                {current.isError ? 'Previsão indisponível.' : 'Sem previsão vigente para este horário.'}{' '}
                Consulte as leituras da estação em Histórico.
              </p>
            )}
          </div>
          <div className="pw-zone">Horário de Brasília</div>
        </Content>
      </Layer>
    </Root>
  );
}
