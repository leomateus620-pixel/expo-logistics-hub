import { lazy, Suspense, useState, useId } from 'react';
import {
  ArrowUpRight,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Check,
  Clock3,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  MapPin,
  MessageCircle,
  PenLine,
  RefreshCcw,
  ShieldCheck,
  TriangleAlert,
  UserRound,
  UsersRound,
  Volume2,
  X,
  ChartNoAxesCombined,
  Ruler,
  Layers,
  Link2,
  BookOpenText,
  Search,
  LayoutGrid,
  CalendarRange,
  CheckCircle2,
  type LucideIcon,
} from 'lucide-react';
import { type Card, type Answer, type Draft, type Action, type Item, dateLabel, percent } from './transport';
import { ActionButton, Disclosure } from './controls';
import type { Conversation } from './useConversation';

const ShareChart = lazy(() => import('./ShareChart'));
const time = (s?: string | null) => (s ? s.replace(':', 'h').replace('h00', 'h') : '');
const longDate = (s: string) => dateLabel(s).replace(/^./, (l) => l.toUpperCase());
const date = (s?: string | null) =>
  s
    ? new Date(s + 'T12:00Z').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' })
    : 'Sem data';
const range = (a?: string | null, b?: string | null) => [time(a), time(b)].filter(Boolean).join(' – ');
const localHour = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  });
const money = (fields: { value?: string }[]) => fields.some((f) => f.value?.includes('R$'));
type Props = { c: Conversation; item: Answer };
const statusText = (s: string) => s.replaceAll('_', ' ').replace(/^./, (l) => l.toUpperCase());
const eventTime = (e: Item) => (e.start ? range(e.start, e.end) : e.timeLabel || 'Sem horário');

function Week({ start, events, next }: { start: string; events: Item[]; next: string | null }) {
  const active = events.find((e) => e.id === next)?.date;
  return (
    <ol className="fa-week" aria-label="Semana de segunda-feira a domingo">
      {['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((day, i) => {
        const date = new Date(start + 'T12:00Z');
        date.setUTCDate(date.getUTCDate() + i);
        const value = date.toISOString().slice(0, 10);
        const occupied = events.some(
          (e) =>
            e.date &&
            e.date <= value &&
            ((e.endDate || e.date) > value ||
              ((e.endDate || e.date) === value && (e.date === value || e.end !== '00:00'))),
        );
        return (
          <li data-active={active === value || undefined} data-occupied={occupied || undefined} key={day}>
            <span>{day}</span>
            <strong>{date.getUTCDate()}</strong>
            {occupied && <span className="sr-only">com evento</span>}
          </li>
        );
      })}
    </ol>
  );
}
function Agenda({ card, c }: { card: Extract<Card, { type?: 'agenda' }>; c: Conversation }) {
  const [selected, setSelected] = useState<string>();
  const base = useId();
  return (
    <div className="fa-agenda">
      <h3>
        <CalendarDays aria-hidden size={18} />
        {card.title}
        <span className="fa-counter">{card.total}</span>
      </h3>
      {card.weekStart && <Week start={card.weekStart} events={card.events} next={card.next} />}
      <ol>
        {card.events.map((event, i) => {
          const open = selected === event.id;
          const next = card.next === event.id;
          const id = base + '-' + i;
          const same =
            !card.weekStart &&
            event.date &&
            event.date === card.events[0].date &&
            card.events.every((e) => e.date === event.date);
          return (
            <li key={event.id} data-next={next || undefined}>
              <div className="fa-dot" aria-hidden="true" />
              <div className="fa-event">
                <button
                  type="button"
                  className="fa-event-title"
                  aria-controls={id}
                  aria-expanded={open}
                  onClick={() => setSelected(open ? undefined : event.id)}
                >
                  <span className="fa-when">
                    <Clock3 size={14} aria-hidden />
                    {!same && date(event.date) + ' · '}
                    {eventTime(event)}
                    {next && <small>Próximo</small>}
                  </span>
                  <strong>{event.title}</strong>
                  {event.place && (
                    <span className="fa-place">
                      <MapPin size={14} aria-hidden />
                      {event.place}
                    </span>
                  )}
                  <ChevronDown aria-hidden size={18} className="fa-caret" />
                </button>
                <div id={id} hidden={!open} className="fa-event-more">
                  {event.date && (
                    <p>
                      {longDate(event.date)}
                      {event.endDate && event.endDate !== event.date ? ' a ' + date(event.endDate) : ''}
                    </p>
                  )}
                  <p>{statusText(event.status)}</p>
                  {event.description && <p>{event.description}</p>}
                  {!!event.people.length && (
                    <p>
                      <UsersRound aria-hidden size={14} />
                      {event.people.join(', ')}
                    </p>
                  )}
                  {event.subevents.map((x, i) => (
                    <p key={i}>
                      <CalendarClock size={14} aria-hidden />
                      {x}
                    </p>
                  ))}
                  <ActionButton
                    icon={ArrowUpRight}
                    onClick={() => c.send({ kind: 'action', action: 'open', id: event.id })}
                  >
                    Ver evento
                  </ActionButton>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
function Fields({
  fields,
  hidden = false,
}: {
  fields: { label?: string; value?: string }[];
  hidden?: boolean;
}) {
  return (
    <dl className="fa-fields">
      {fields.map((f, index) => (
        <div key={index}>
          <dt>{f.label}</dt>
          <dd>{hidden ? '••••' : f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
const inventoryTerms = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().split(/\s+/).filter(Boolean);
function Inventory({ card }: { card: Extract<Card, { type?: 'inventory' }> }) {
  const listId = useId();
  const sold = card.status === 'SOLD';
  const [expanded, setExpanded] = useState<number | null>(sold ? 0 : null);
  const [search, setSearch] = useState('');
  const num = (n: number) => n.toLocaleString('pt-BR');
  const terms = inventoryTerms(search);
  const groups = !terms.length
    ? card.groups
    : card.groups.flatMap((group) => {
        const names = group.names?.filter((name) => {
          const tokens = inventoryTerms(group.label + ' ' + name);
          return terms.every((term) =>
            tokens.some((token) => (/^\d+$/.test(term) ? token === term : token.includes(term))),
          );
        });
        return names?.length ? [{ ...group, count: names.length, names }] : [];
      });
  const breakdown = [
    ['Lotes', card.total - card.food - card.modules],
    ['Módulos', card.modules],
    ['Alimentação', card.food],
  ] as const;
  const headline = sold
    ? card.total === 1
      ? 'Espaço vendido'
      : 'Espaços vendidos'
    : card.total === 1
      ? 'Espaço disponível'
      : 'Espaços disponíveis';
  return (
    <div className="fa-stock" data-status={card.status}>
      <h3>
        <LayoutGrid size={18} aria-hidden />
        {card.title}
      </h3>
      <div className="fa-progress">
        <div>
          <small>{headline}</small>
          <strong>{num(card.total)}</strong>
          <p>
            {percent(card.total, card.commercial)} de {num(card.commercial)} espaços
          </p>
        </div>
        <Suspense fallback={<span className="fa-ring" />}>
          <ShareChart numerator={card.total} denominator={card.commercial} />
        </Suspense>
      </div>
      {(card.food > 0 || card.modules > 0) && (
        <dl className="fa-stock-split">
          {breakdown.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{num(value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {sold && card.total > 8 && (
        <label className="fa-filter">
          <Search size={15} aria-hidden />
          <input
            type="search"
            value={search}
            autoComplete="off"
            maxLength={80}
            aria-label="Filtrar espaços vendidos por número ou localização"
            placeholder="Número ou localização"
            onChange={(e) => {
              setSearch(e.target.value);
              setExpanded(0);
            }}
          />
        </label>
      )}
      {terms.length > 0 && (
        <small className="fa-filter-results" role="status">
          {groups.length
            ? 'Espaços encontrados · ' + num(groups.reduce((n, g) => n + g.count, 0))
            : 'Nenhum espaço na lista com esse filtro.'}
        </small>
      )}
      {groups.map((group, i) => {
        const id = listId + '-' + i;
        const visible = i === expanded;
        if (!group.names)
          return (
            <div className="fa-stock-total" key={group.label}>
              <span>{group.label}</span>
              <b>{num(group.count)}</b>
              <span aria-hidden className="fa-stock-meter">
                <span style={{ width: (group.count / card.total) * 100 + '%' }} />
              </span>
            </div>
          );
        return (
          <div className="fa-stock-group" key={group.label}>
            <Disclosure
              icon={MapPin}
              label={group.label + ' · ' + num(group.count)}
              expanded={visible}
              aria-controls={id}
              onClick={() => setExpanded(visible ? null : i)}
            />
            <div id={id} hidden={!visible}>
              {visible && (
                <ul aria-label={group.label}>
                  {group.names.map((name, n) => (
                    <li key={n}>{name}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Progress({ card }: { card: Extract<Card, { type?: 'progress' }> }) {
  const [expanded, setExpanded] = useState(false);
  const unit = card.unit;
  const part = percent(card.numerator, card.denominator);
  const number = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
  const id = useId();
  return (
    <>
      <h3>
        <ChartNoAxesCombined aria-hidden size={18} />
        {card.title}
      </h3>
      <div className="fa-progress">
        <div>
          <small>{unit === 'm²' ? 'Área vendida' : 'Espaços vendidos'}</small>
          <strong>{part}</strong>
          <p>
            {number(card.numerator)} de {number(card.denominator)} {unit}
          </p>
        </div>
        <Suspense fallback={<span className="fa-ring" />}>
          <ShareChart numerator={card.numerator} denominator={card.denominator} />
        </Suspense>
      </div>
      <Disclosure
        icon={Layers}
        label="Composição da base"
        expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        aria-controls={id}
      />
      <div id={id} hidden={!expanded}>
        <Fields fields={card.fields} />
      </div>
    </>
  );
}
function Venue({ card }: { card: Extract<Card, { type?: 'venue' }> }) {
  return (
    <>
      <h3>
        <CalendarRange aria-hidden size={18} />
        {card.title}
      </h3>
      <ul className="fa-intervals">
        {card.intervals.map((slot, i) => (
          <li key={i} data-free={(slot.free && !slot.pending) || undefined}>
            <span>{range(slot.from, slot.to)}</span>
            <span className="fa-slot-line" aria-hidden="true" />
            <span>
              {i ? 'Alternativa' : slot.pending ? 'Pendente' : slot.free ? 'Sem bloqueio' : 'Ocupado'}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
const labels = {
  SOLD: 'Vendido',
  SALE_OPEN: 'Venda em aberto',
  AVAILABLE: 'Disponível',
  BLOCKED: 'Bloqueado',
  IN_NEGOTIATION: 'Em negociação',
  RESERVED: 'Reservado',
  UNAVAILABLE: 'Indisponível',
  CEDED: 'Espaço cedido',
};
function Numeric({ card }: { card: Extract<Card, { type?: 'lot' | 'summary' }> }) {
  const [hidden, setHidden] = useState(false);
  const sensitive = card.type === 'summary' ? card.private : money(card.fields);
  const Icon = card.type === 'lot' ? MapPin : sensitive ? ShieldCheck : FileText;
  return (
    <>
      <h3>
        <Icon size={18} aria-hidden />
        {card.title}
      </h3>
      {card.type === 'lot' && (
        <div className="fa-map">
          <span className="fa-lot" data-lot={card.status}>
            {labels[card.status]}
          </span>
        </div>
      )}
      <Fields fields={card.fields} hidden={hidden} />
      {sensitive && (
        <ActionButton icon={hidden ? Eye : EyeOff} className="fa-plain" onClick={() => setHidden(!hidden)}>
          {hidden ? 'Mostrar dados' : 'Ocultar dados'}
        </ActionButton>
      )}
    </>
  );
}
function List({ names, icon: Icon, label }: { names: string[]; icon: LucideIcon; label: string }) {
  if (!names?.length) return null;
  return (
    <div className="fa-links">
      <small>
        <Icon size={15} aria-hidden />
        {label}
      </small>
      <div>
        {names.map((name, i) => (
          <span key={i}>{name}</span>
        ))}
      </div>
    </div>
  );
}
function Detail({ draft: d, review, saved }: { draft: Draft; review: boolean; saved: boolean }) {
  const Icon = saved ? CheckCircle2 : review ? CalendarCheck2 : CalendarPlus;
  return (
    <>
      <h3>
        <Icon aria-hidden size={18} />
        {saved ? 'Evento criado' : review ? 'Confere antes de criar' : 'Rascunho de reunião'}
      </h3>
      {d.title && <strong className="fa-subtitle">{d.title}</strong>}
      <div className="fa-info">
        {d.date && (
          <span>
            <CalendarDays aria-hidden size={16} />
            {longDate(d.date)}
          </span>
        )}
        {(d.start || d.end) && (
          <span>
            <Clock3 aria-hidden size={16} />
            {range(d.start, d.end)}
          </span>
        )}
        {d.place && (
          <span>
            <MapPin aria-hidden size={16} />
            {d.place}
          </span>
        )}
      </div>
      <List names={d.people} icon={UserRound} label="Responsáveis" />
      <List names={d.units} icon={Link2} label="Comissões" />
      {d.effects.length > 0 && (
        <ul className="fa-effects">
          {d.effects.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      )}
      {d.warnings.map((s, i) => (
        <p key={i} className="fa-warning">
          <TriangleAlert aria-hidden size={16} />
          {s}
        </p>
      ))}
      {review && d.expires && (
        <small className="fa-expiry">Confirmação válida até {localHour(d.expires)}.</small>
      )}
    </>
  );
}
function Choices({ choices, c }: { choices: string[]; c: Conversation }) {
  if (!choices.length) return null;
  return (
    <ol className="fa-choices">
      {choices.map((label, i) => (
        <li key={i}>
          <button type="button" onClick={() => c.send({ kind: 'choose', index: i }, label)}>
            <span>{i + 1}</span>
            {label}
            <ChevronDown aria-hidden size={16} />
          </button>
        </li>
      ))}
    </ol>
  );
}
export function ResultCard({ item, c }: Props) {
  const card = item.card;
  if (!card) return null;
  return (
    <section className="fa-card" data-card={card.type} aria-label="Resultado atual">
      {card.type === 'agenda' && <Agenda card={card} c={c} />}
      {card.type === 'draft' && (
        <>
          <Detail draft={card.draft} review={item.status === 'review'} saved={false} />
          <Choices c={c} choices={card.choices} />
        </>
      )}
      {card.type === 'receipt' && <Detail draft={card.draft} saved review={false} />}
      {card.type === 'inventory' && <Inventory key={item.turnId} card={card} />}
      {card.type === 'progress' && <Progress card={card} />}
      {card.type === 'venue' && <Venue card={card} />}
      {(card.type === 'lot' || card.type === 'summary') && <Numeric card={card} />}
      {card.type === 'choice' && <Choices c={c} choices={card.options} />}
      {card.type === 'source' && (
        <>
          <h3>
            <BookOpenText aria-hidden size={18} />
            {card.title}
          </h3>
          <p className="fa-citation">{card.citation}</p>
          <small>
            {card.edition ? 'Edição de ' + card.edition + ' · ' : ''}
            {card.asOf}
          </small>
        </>
      )}
      <div className="fa-source">
        <span>{item.source}</span>
        <time dateTime={item.asOf}>{localHour(item.asOf)}</time>
      </div>
    </section>
  );
}
const controls: Record<Action, [string, LucideIcon]> = {
  today: ['Hoje', CalendarDays],
  tomorrow: ['Amanhã', CalendarClock],
  next: ['Próximo', Clock3],
  new: ['Criar evento', CalendarPlus],
  open: ['Abrir menu', ArrowUpRight],
  area: ['Por área', Ruler],
  availableCount: ['Disponíveis', LayoutGrid],
  soldList: ['Vendidos', MapPin],
  count: ['Por quantidade', Layers],
  confirmed: ['Total confirmado', Check],
  potential: ['Valor comercial', ChartNoAxesCombined],
  history: ['História da feira', Landmark],
  menu: ['Abrir um menu', LayoutGrid],
  private: ['Ler em voz alta', Volume2],
  retry: ['Consultar novamente', RefreshCcw],
};
export function Replies({ item, c }: Props) {
  const card = item.card;
  if (card?.type === 'draft')
    return (
      <div className="fa-actions fa-decision">
        {item.status === 'review' && (
          <ActionButton
            icon={Check}
            className="fa-primary"
            onClick={() =>
              c.send({
                kind: 'confirm',
                via: 'tap',
                phrase: 'Pode criar',
                proposalId: card.draft.proposalId!,
              })
            }
          >
            Criar evento
          </ActionButton>
        )}
        <ActionButton icon={PenLine} onClick={() => c.open('edit')}>
          Ajustar
        </ActionButton>
        <ActionButton icon={X} onClick={() => c.send({ kind: 'cancel' })}>
          Cancelar
        </ActionButton>
      </div>
    );
  const context =
    card?.type === 'agenda'
      ? 'Abrir agenda'
      : card?.type === 'receipt'
        ? 'Abrir evento'
        : card?.type === 'progress' || card?.type === 'inventory'
          ? 'Abrir painel'
          : card?.type === 'lot'
            ? 'Abrir no mapa'
            : card?.type === 'venue'
              ? 'Ver agenda do local'
              : undefined;
  return (
    <div className="fa-actions">
      {item.actions.map((action) => {
        if (action === 'private' && (c.meeting || c.options.textOnly || !item.voice)) return null;
        const [name, Icon] = controls[action];
        const label =
          action === 'open' && context ? context : action === 'today' && !card ? 'Minha agenda hoje' : name;
        return (
          <ActionButton
            key={action}
            icon={Icon}
            className={action === 'open' && card?.type === 'receipt' ? 'fa-primary' : ''}
            onClick={() => (action === 'private' ? c.privateOnce() : c.send({ kind: 'action', action }))}
          >
            {label}
          </ActionButton>
        );
      })}
    </div>
  );
}
