import { useId, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  CircleStop,
  ClipboardCheck,
  Headphones,
  Landmark,
  MessageCircle,
  Mic,
  PackageSearch,
  RefreshCcw,
  Volume2,
} from 'lucide-react';
import type { Card, DailySection } from './transport';
import type { Conversation } from './useConversation';
import { ActionButton, Tool } from './controls';

type Daily = Extract<Card, { type: 'daily' }>;
type Props = { card: Daily; c: Conversation };
const icons = {
  agenda: CalendarClock,
  change: CalendarClock,
  checklist: ClipboardCheck,
  stock: PackageSearch,
  progress: ChartNoAxesCombined,
  month: CalendarDays,
  invite: Landmark,
};
const time = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});
const number = (value: number) => value.toLocaleString('pt-BR');
const count = (value: number, one: string, many: string) => number(value) + ' ' + (value === 1 ? one : many);

function Commercial({ section: s }: { section: Extract<DailySection, { kind: 'progress' }> }) {
  const other = s.total - s.sold - s.open - s.available - s.negotiating;
  const groups = [
    [s.sold, 'Vendido', 'Vendidos', 'sold'],
    [s.open, 'Em venda aberta', 'Em venda aberta', 'open'],
    [s.negotiating, 'Em negociação', 'Em negociação', 'negotiating'],
    [s.available, 'Disponível', 'Disponíveis', 'available'],
    ...(other > 0 ? [[other, 'Outro', 'Outros', 'other'] as const] : []),
  ] as const;
  const w = s.week;
  const diff = w && w.sales - w.previous;
  return (
    <div className="fa-stock">
      <p>
        <strong>{number(s.total)}</strong> {s.detail}
      </p>
      {s.total > 0 && (
        <div aria-hidden className="fa-strip">
          {groups.map(([value, , , status]) => (
            <i key={status} data-group={status} style={{ flex: value }} />
          ))}
        </div>
      )}
      <dl>
        {groups.map(([value, one, many, status]) => (
          <div key={status}>
            <dt>
              <i data-group={status} />
              {value === 1 ? one : many}
            </dt>
            <dd>{number(value)}</dd>
          </div>
        ))}
      </dl>
      {w && (
        <div className="fa-movements">
          <strong>{s.period}</strong>
          <p>
            {count(w.sales, 'venda confirmada', 'vendas confirmadas')} ·{' '}
            {count(w.spaces, 'espaço', 'espaços')}
            {w.contracts !== undefined && ' · ' + count(w.contracts, 'contrato ativo', 'contratos ativos')}
          </p>
          <p>{count(w.opened, 'nova negociação', 'novas negociações')}</p>
          {diff !== undefined && (
            <small>
              {diff === 0
                ? 'Mesmo número de vendas'
                : count(Math.abs(diff), 'venda', 'vendas') + (diff > 0 ? ' a mais' : ' a menos')}{' '}
              que na semana anterior até esta hora.
            </small>
          )}
        </div>
      )}
    </div>
  );
}

function Monthly({ section: s }: { section: Extract<DailySection, { kind: 'month' }> }) {
  return (
    <>
      <p className="fa-daily-detail">{s.detail}</p>
      {s.total > 0 && s.leaders.length > 0 && (
        <div className="fa-leaders">
          <strong>{s.leaders.length > 1 ? 'Empate na liderança' : 'Liderança'}</strong>
          <ul>
            {s.leaders.map(({ name, count }, index) => (
              <li key={index}>
                <span>{name}</span>
                <b>{number(count)}</b>
                <div aria-hidden className="fa-strip">
                  <i style={{ width: Math.min(count / s.total, 1) * 100 + '%' }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Fact({ section: s }: { section: DailySection }) {
  const Icon = icons[s.kind];
  return (
    <>
      <div className="fa-period">
        <Icon aria-hidden size={16} />
        {s.kind === 'progress' ? s.source : s.period}
      </div>
      <h3>
        {s.kind === 'month' && <b>{number(s.total)} </b>}
        {s.title}
      </h3>
      {s.kind === 'progress' ? (
        <Commercial section={s} />
      ) : s.kind === 'month' ? (
        <Monthly section={s} />
      ) : (
        <>
          {s.kind === 'checklist' && (
            <div className="fa-checklist">
              <strong>
                Pendências · {number(s.pending)} de {count(s.total, 'item', 'itens')}
              </strong>
              {s.total > 0 && (
                <div aria-hidden className="fa-strip">
                  <i style={{ width: Math.max(0, 1 - s.pending / s.total) * 100 + '%' }} />
                </div>
              )}
            </div>
          )}
          {s.kind === 'stock' && (
            <strong className="fa-stock-alert">
              {count(s.total, 'produto abaixo do mínimo', 'produtos abaixo do mínimo')}
            </strong>
          )}
          <p className="fa-daily-detail">{s.detail}</p>
        </>
      )}
    </>
  );
}

function Highlights({
  card,
  c,
  selected,
  setSelected,
}: Props & {
  selected: number;
  setSelected: (index: number) => void;
}) {
  const section = card.sections[selected];
  const id = useId();
  if (!c.reply) return null;
  const asOf = c.reply.asOf;
  const updated = time.format(new Date(asOf));
  return (
    <fieldset className="fa-results" disabled={c.busy}>
      {card.sections.length > 1 && (
        <div className="fa-choices-daily">
          {card.sections.map((s, index) => {
            const Icon = icons[s.kind];
            const label = s.kind === 'progress' ? 'Comercial' : 'Agenda';
            return (
              <button
                type="button"
                key={index}
                aria-expanded={selected === index}
                aria-controls={id}
                onClick={() => setSelected(selected === index ? -1 : index)}
              >
                <span>
                  <Icon aria-hidden size={16} />
                  {label}
                  <ChevronDown aria-hidden className="fa-caret" size={15} />
                </span>
                {s.kind === 'progress'
                  ? count(s.total, 'espaço', 'espaços')
                  : s.kind === 'month'
                    ? count(s.total, 'evento', 'eventos')
                    : s.period}
              </button>
            );
          })}
        </div>
      )}
      {section ? (
        <section id={id} className="fa-highlight" data-kind={section.kind} aria-label="Destaque do dia">
          <Fact section={section} />
          <div className="fa-actions">
            <ActionButton
              icon={ArrowUpRight}
              className="fa-primary"
              onClick={() => c.daily('open', selected)}
            >
              {section.action}
            </ActionButton>
            <ActionButton icon={CircleHelp} className="fa-plain" onClick={() => c.daily('explain', selected)}>
              Me explica
            </ActionButton>
          </div>
          <div className="fa-source">
            <span>
              {section.kind !== 'progress' && section.source + ' · '}
              {section.scope}
            </span>
            <time dateTime={asOf} aria-label={'Atualizado às ' + updated + ', horário de São Paulo'}>
              {updated}
            </time>
          </div>
        </section>
      ) : (
        <div id={id} hidden />
      )}
    </fieldset>
  );
}

export function DailyCard({ card, c }: Props) {
  const [selected, setSelected] = useState(0);
  const welcome = c.mode === 'welcome';
  const audio = !!c.reply?.voice && !c.options.textOnly && !c.meeting;
  const talking = c.voice.playback === 'speaking' || c.voice.playback === 'preparing';
  const local = !!c.voice.caption && c.voice.caption === c.reply?.localReading;
  const checking = welcome && c.busy;
  const label =
    audio && c.voice.playback === 'speaking'
      ? local
        ? 'Voz local · pt-BR'
        : card.voiceLabel
      : checking
        ? 'Conferindo acesso…'
        : 'Fenasoja AI';
  return (
    <div className="fa-daily" data-card="daily">
      {welcome && (
        <Tool label="Recolher saudação" icon={ChevronDown} onClick={c.minimize} className="fa-retract" />
      )}
      <div
        className="fa-daily-body"
        onScroll={(event) => {
          const target = event.currentTarget;
          target
            .closest<HTMLElement>('.fa-shell')
            ?.style.setProperty('--daily-scroll', -target.scrollTop + 'px');
        }}
      >
        <header>
          {(welcome || c.voice.playback === 'speaking') && <small>{label}</small>}
          <h2>{card.headline}</h2>
        </header>
        <p className="fa-invitation">
          {card.body}
          {card.coffee && welcome && (
            <svg aria-hidden className="fa-steam" viewBox="0 0 42 48">
              <path d="M15 43C25 28 4 22 18 7" />
              <path d="M27 39C37 23 17 18 30 3" />
            </svg>
          )}
        </p>
        {c.problem ? (
          <div className="fa-problem">
            <p>{c.problem}</p>
            <ActionButton icon={RefreshCcw} onClick={c.retry} disabled={c.busy}>
              Tentar de novo
            </ActionButton>
          </div>
        ) : (
          <Highlights card={card} c={c} selected={selected} setSelected={setSelected} />
        )}
        {local && (
          <p className="fa-notice" aria-live="off">
            {c.voice.caption}
          </p>
        )}
        {welcome && c.voice.notice && <small>{c.voice.notice}</small>}
      </div>
      <div className="fa-daily-tools">
        {welcome && (
          <>
            <ActionButton
              icon={MessageCircle}
              className="fa-plain"
              disabled={c.busy}
              onClick={() => (selected > 0 ? c.daily('explain', selected) : c.type())}
            >
              Conversar
            </ActionButton>
            {audio && (
              <Tool label="Conversar por voz" icon={Mic} disabled={c.busy} onClick={() => c.start()} />
            )}
            {checking || talking ? (
              <Tool
                label={checking ? 'Interromper consulta' : 'Interromper fala'}
                icon={CircleStop}
                className="fa-stop"
                onClick={c.interrupt}
              />
            ) : (
              audio && (
                <ActionButton icon={Volume2} className="fa-plain" onClick={c.replay}>
                  Ouvir
                </ActionButton>
              )
            )}
          </>
        )}
        {audio && c.reply?.localReading && (
          <ActionButton
            icon={Headphones}
            className="fa-plain"
            onClick={c.privateOnce}
            disabled={c.busy || local}
          >
            Ouvir resumo
          </ActionButton>
        )}
      </div>
    </div>
  );
}
