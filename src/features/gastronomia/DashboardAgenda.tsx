import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, CalendarDays, ChevronRight, Clock3, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { localDay } from './period';
import type { MenuProps } from './shared';
import './dashboardAgenda.css';

const agendaPath = '/comissoes/gastronomia/agenda';
const weekdays = new Intl.DateTimeFormat('pt-BR', {weekday: 'long', timeZone: 'UTC'});
const months = new Intl.DateTimeFormat('pt-BR', {month: 'short', timeZone: 'UTC'});
const clock = new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});

export async function readUpcomingGastroEvents(orgId: string, edition: number, now = new Date()) {
  const today = localDay(now);
  const currentTime = clock.format(now);
  // The institutional agenda also includes the preparation years of this edition.
  const scoped = () => supabase.from('cronograma_eventos').select(
    'id,title,start_date,end_date,start_time,event_time,end_time,location,links:cronograma_evento_comissoes!cronograma_evento_comissoes_event_org_fkey!inner(unit:commissions!cronograma_evento_comissoes_commission_org_fkey!inner(id))'
  )
    .eq('org_id', orgId).eq('links.unit.slug', 'gastronomia')
    .eq('links.unit.is_active', true).eq('links.unit.is_official', true).eq('links.unit.is_legacy', false)
    .eq('has_exact_date', true).gte('start_date', today).lte('start_date', edition + '-12-31')
    .not('status', 'in', '(concluido,concluído,completed,cancelado,cancelled,canceled,draft,rascunho)')
    .or('start_date.gt.' + today + ',end_date.gt.' + today + ',end_time.gte.' + currentTime +
      ',and(end_time.is.null,start_time.gte.' + currentTime + '),and(end_time.is.null,start_time.is.null,event_time.gte.' + currentTime +
      '),and(end_time.is.null,start_time.is.null,event_time.is.null)');
  // Historical events can have event_time only. Merge two ordered, bounded streams.
  const [timed, legacy] = await Promise.all([
    scoped().not('start_time', 'is', null).order('start_date').order('start_time').order('id').limit(3),
    scoped().is('start_time', null).order('start_date').order('event_time', {nullsFirst: false}).order('id').limit(3),
  ]);
  if (timed.error) throw timed.error;
  if (legacy.error) throw legacy.error;
  const sortKey = (row: NonNullable<typeof timed.data>[number]) => [row.start_date, row.start_time || row.event_time || '24:00', row.id].join(' ');
  return [...timed.data, ...legacy.data].sort((a,b) => sortKey(a).localeCompare(sortKey(b))).slice(0,3);
}

function dateLabel(day: string) {
  return day.split('-').reverse().join('/');
}

export default function DashboardAgenda({orgId, edition, userId, projectId}: MenuProps & {orgId: string; edition: number}) {
  const query = useQuery({
    queryKey: ['gastronomia', userId, projectId, 'agenda', orgId, localDay(), edition],
    queryFn: () => readUpcomingGastroEvents(orgId, edition),
    enabled: Boolean(userId && projectId && orgId),
    retry: 1, refetchInterval: 60_000, meta: {persist: false},
  });
  return <section className="gastro-agenda" aria-labelledby="gastro-agenda-title">
    <header><span className="gastro-agenda-icon"><CalendarDays size={19} aria-hidden="true"/></span>
      <div><p>Agenda institucional</p><h2 id="gastro-agenda-title">Próximos eventos</h2></div>
    </header>
    {query.isPending ? <p role="status">Consultando a agenda…</p>
      : query.isError ? <div role="alert">Erro ao consultar a agenda. <button onClick={() => query.refetch()}>Tentar novamente</button></div>
      : query.data.length === 0 ? <p>Sem eventos agendados para a Gastronomia até o fim de {edition}.</p>
      : <ul>{query.data.map(event => {
        const day = event.start_date!;
        const date = new Date(day + 'T12:00:00Z');
        const start = (event.start_time || event.event_time)?.slice(0,5);
        const end = event.end_time?.slice(0,5);
        return <li key={event.id}><Link to={agendaPath + '?event=' + encodeURIComponent(event.id)}>
          <time dateTime={day} className="gastro-agenda-date" aria-label={dateLabel(day)}>
            <span>{months.format(date).replace('.', '')}</span><strong>{day.slice(8)}</strong>
          </time>
          <span className="gastro-agenda-item"><span className="gastro-agenda-weekday">{weekdays.format(date)} · {date.getUTCFullYear()}</span>
            <strong>{event.title}</strong>
            <span className="gastro-agenda-meta"><span><Clock3 size={13} aria-hidden="true"/>{start ? start + (end ? ' – ' + end : '') : end ? 'Até ' + end : 'Horário a definir'}</span>
              {event.end_date && event.end_date !== day && <span>Até {dateLabel(event.end_date)}</span>}
              {event.location && <span><MapPin size={13} aria-hidden="true"/>{event.location}</span>}
            </span>
          </span>
          <ChevronRight className="gastro-agenda-chevron" size={17} aria-hidden="true"/>
        </Link></li>;
      })}</ul>}
    <Link className="gastro-agenda-all" to={agendaPath}>Abrir agenda da Gastronomia <ArrowUpRight size={15} aria-hidden="true"/></Link>
  </section>;
}
