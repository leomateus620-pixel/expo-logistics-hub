import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  Clock3,
  History,
  LockKeyhole,
  List,
  Info,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { STATUS_CONFIG } from '../constants';
import { stockColor } from './timelinePalette';
import { formatDay, sectorName, type ReplayIndex, type Stock, type TimelineData } from './timeline';
import type { ReplaySession } from './replaySession';
import './timeline.css';

const units = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many);
export async function loadTimeline(project: string, signal: AbortSignal) {
  const { data, error } = await supabase
    .rpc('commercial_map_timeline', { p_project_id: project })
    .abortSignal(signal);
  if (error || !data) throw error ?? new Error('Resposta vazia');
  return data as unknown as TimelineData;
}

function MovementMarks({ index, session }: { index: ReplayIndex; session: ReplaySession }) {
  const [detail, setDetail] = useState('');
  const groups = useMemo(() => {
    const days = [...index.activity.keys()].filter((day) => day > 0 && day <= index.last).sort((a, b) => a - b);
    const bins = new Map<number, number[]>();
    for (const day of days) {
      const bin = Math.floor((day * 14) / Math.max(1, index.last));
      if (!bins.has(bin)) bins.set(bin, []);
      bins.get(bin)!.push(day);
    }
    return [...bins.values()];
  }, [index]);
  return (
    <div className="ct-marks" aria-label="Dias de movimento">
      {groups.map((days) => {
        const day = days[0],
          last = days[days.length - 1],
          summary = index.summary.get(day);
        const title =
          days.length > 1
            ? formatDay(index.dayLabel(day), true) +
              ' a ' +
              formatDay(index.dayLabel(last), true) +
              ' · ' +
              days.length +
              ' dias com movimento · ' +
              units(
                days.reduce((n, d) => n + (index.summary.get(d)?.completed ?? 0), 0),
                'venda concluída',
                'vendas concluídas',
              )
            : formatDay(index.dayLabel(day), true) +
              ' · ' +
              units(summary?.completed ?? 0, 'venda concluída', 'vendas concluídas') +
              ' · ' +
              units(index.activity.get(day)!.size, 'lote', 'lotes');
        return (
          <button
            key={day}
            style={{ left: (day / index.last) * 100 + '%' }}
            aria-label={title}
            title={title}
            onMouseEnter={() => setDetail(title)}
            onMouseLeave={() => setDetail('')}
            onFocus={() => setDetail(title)}
            onBlur={() => setDetail('')}
            onClick={() => {
              session.move(day);
              setDetail(title);
            }}
          />
        );
      })}
      {detail && <output>{detail}</output>}
    </div>
  );
}

export function TimelineControls({
  session,
  project,
  onClose,
  load = loadTimeline,
}: {
  session: ReplaySession;
  project: string;
  onClose: () => void;
  load?: typeof loadTimeline;
}) {
  const { index, frame, playing, speed, fixed, selected, error } = useStore(session.store);
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    session.store.setState({ error: false });
    load(project, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) session.ready(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) session.store.setState({ error: true });
      });
    return () => {
      abort.abort();
      session.dispose();
    };
  }, [load, project, retry, session]);
  const today = frame && frame.day === index!.last;
  const dayTitle = today && !index!.data.firstAt ? 'Hoje' : frame?.day ? 'Dia ' + frame.day : 'Início';
  const missing =
    frame &&
    frame.unknown +
      frame.missingShapes +
      index!.data.undatedSales +
      index!.data.unverifiedCompletions +
      frame.unmatched >
      0;
  const legend: Stock[] = ['AVAILABLE', 'SALE_OPEN', 'SOLD'];
  const other = frame
    ? [...new Set(frame.polygons.map((p) => p.status))].filter((s) => !legend.includes(s))
    : [];
  const legendItem = (s: Stock) => (
    <span key={s}>
      <i style={{ background: stockColor(s) }} />
      {s === 'UNKNOWN' ? 'Sem evidência' : STATUS_CONFIG[s].label}
    </span>
  );
  return (
    <>
      <aside className={'ct-panel' + (expanded ? ' ct-expanded' : '')} aria-label="Movimento comercial do dia">
        <header>
          <span>
            <History size={16} /> Linha do tempo comercial
          </span>
          <button ref={close} onClick={onClose} aria-label="Sair da linha do tempo">
            <X />
          </button>
        </header>
        {frame && index ? (
          <>
            <div className="ct-day">
              <div>
                <span>{dayTitle}</span>
                <h2><time dateTime={frame.date}>{formatDay(frame.date)}</time></h2>
              </div>
              <button
                className="ct-expand"
                aria-expanded={expanded}
                aria-controls="ct-details"
                onClick={() => setExpanded((v) => !v)}
              >
                <List aria-hidden="true" />{expanded ? 'Recolher' : 'Detalhes'} <ChevronDown aria-hidden="true" />
              </button>
            </div>
            <p className="ct-mobile-summary">
              {units(frame.completed, 'venda concluída', 'vendas concluídas')} ·{' '}
              {units(frame.covered, 'lote', 'lotes')}
            </p>
            <div className="ct-details" id="ct-details">
              <section className="ct-totals">
                <div>
                  <b>{frame.completed}</b>
                  <span>{frame.completed === 1 ? 'venda concluída' : 'vendas concluídas'}</span>
                </div>
                <div>
                  <b>{frame.covered}</b>
                  <span>{frame.covered === 1 ? 'lote abrangido' : 'lotes abrangidos'}</span>
                </div>
              </section>
              <p className="ct-secondary">
                {units(frame.opened, 'venda em aberto registrada', 'vendas em aberto registradas')} ·{' '}
                {units(frame.signed, 'lote assinado', 'lotes assinados')} no dia
              </p>
              <h3>Operações do dia</h3>
              {frame.cards.map((card) => (
                <button
                  className="ct-company"
                  key={card.id}
                  aria-pressed={selected === card.id}
                  onClick={() => session.select(card.id)}
                >
                  <strong>
                    {card.name}
                    {selected === card.id && <Check size={16} />}
                  </strong>
                  <span>{card.sectors.map(sectorName).join(' · ')}</span>
                  <b>
                    1 venda · {units(card.lots.length, 'lote', 'lotes')}
                  </b>
                  <small>
                    {[
                      card.completed > 0 &&
                        (card.completed === 1 ? 'Venda concluída' : card.completed + ' vendas concluídas'),
                      card.kinds.has('signed') && !card.completed && 'Assinatura de item',
                      card.kinds.has('open') && 'Venda em aberto',
                      card.kinds.has('registered') && 'Venda registrada',
                      card.kinds.has('legacy') && 'Registro legado',
                      card.kinds.has('revision') && 'Revisão',
                      card.kinds.has('cancelled') && 'Cancelamento',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </button>
              ))}
              {!frame.cards.length && (
                <p className="ct-empty">
                  {frame.day > 0 && !missing && frame.changed.size === 0 && <strong>Sem movimento. </strong>}
                  {frame.day > 0 && frame.changed.size > 0 && (
                    <strong>
                      {units(
                        frame.changed.size,
                        'lote com mudança de situação',
                        'lotes com mudança de situação',
                      )}
                      .{' '}
                    </strong>
                  )}
                  {!index.data.firstAt
                    ? 'Primeiro registro sem data comprovada.'
                    : frame.day === 0
                      ? 'Estado anterior ao primeiro registro de venda.'
                      : index.data.undatedSales
                        ? 'Nenhuma venda com data comprovada neste dia.'
                        : 'Nenhuma venda neste dia.'}
                </p>
              )}
              <div className="ct-stock">{frame.sold} lotes vendidos até esta data</div>
              {missing && (
                <details className="ct-coverage">
                  <summary><Info size={14} aria-hidden="true" />Histórico incompleto<ChevronDown size={14} aria-hidden="true" /></summary>
                  {frame.unknown > 0 && <p>{frame.unknown} lotes sem estado comprovado.</p>}
                  {frame.missingShapes > 0 && (
                    <p>{frame.missingShapes} lotes sem planta comprovada neste quadro.</p>
                  )}
                  {index.data.undatedSales > 0 && (
                    <p>{index.data.undatedSales} registros sem data de abertura comprovada no período.</p>
                  )}
                  {index.data.unverifiedCompletions > 0 && (
                    <p>{index.data.unverifiedCompletions} itens sem marco comprovado de conclusão do pedido.</p>
                  )}
                  {frame.unmatched > 0 && <p>{frame.unmatched} lotes atuais sem histórico para comparação.</p>}
                </details>
              )}
              {today && (
                <p className="ct-reconciled">
                  {frame.conflicts
                    ? units(frame.conflicts, 'lote divergente', 'lotes divergentes') +
                      ' entre histórico, vendas e estoque.'
                    : 'Sem divergências nas comparações disponíveis.'}{' '}
                  Atualizado às{' '}
                  {new Date(index.data.asOf).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.
                </p>
              )}
            </div>
            <div className="ct-legend">
              {legend.map(legendItem)}
              {other.map(legendItem)}
            </div>
          </>
        ) : (
          <div className="ct-loading" role="status">
            {error ? (
              <>
                Falha ao carregar o histórico.
                <button onClick={() => setRetry((r) => r + 1)}>Tentar novamente</button>
              </>
            ) : (
              'Carregando histórico…'
            )}
          </div>
        )}
      </aside>
      {frame && index && (
        <section className="ct-player" aria-label="Reprodução da linha do tempo">
          <div className="ct-track-labels">
            <span>Início</span>
            <strong>
              <Clock3 size={12} />
              {dayTitle} · {formatDay(frame.date, true)}
            </strong>
            <span>Hoje</span>
          </div>
          <div className="ct-track">
            <input
              type="range"
              min={0}
              max={index.last}
              value={frame.day}
              aria-label="Dia da linha do tempo"
              aria-valuetext={dayTitle + ' · ' + formatDay(frame.date)}
              onPointerDown={session.pause}
              onChange={(e) => session.move(Number(e.target.value))}
            />
            <MovementMarks index={index} session={session} />
          </div>
          <div className="ct-actions">
            <button
              className="ct-play"
              disabled={Boolean(today) && !playing}
              onClick={playing ? session.pause : session.play}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? 'Pausar' : frame.day ? 'Continuar' : 'Reproduzir'}
            </button>
            <button
              disabled={!frame.day}
              onClick={() => session.move(frame.day - 1)}
              aria-label="Dia anterior"
              title="Dia anterior"
            >
              <ChevronLeft />
            </button>
            <button
              disabled={Boolean(today)}
              onClick={() => session.move(frame.day + 1)}
              aria-label="Próximo dia"
              title="Próximo dia"
            >
              <ChevronRight />
            </button>
            <button
              onClick={() => session.move(index.last ? 1 : 0)}
              aria-label="Primeiro dia"
              title="Primeiro dia"
            >
              <ChevronsLeft />
            </button>
            <select
              aria-label="Velocidade"
              value={speed}
              onChange={(e) => session.speed(Number(e.target.value))}
            >
              {[0.5, 1, 2, 4].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
            <button className="ct-fix" aria-pressed={fixed} aria-label="Fixar câmera" onClick={session.fix}>
              <LockKeyhole />
              <span>Fixar câmera</span>
            </button>
            <button className="ct-today" onClick={() => session.move(index.last)} aria-label="Ir para hoje">
              Hoje
            </button>
          </div>
        </section>
      )}
    </>
  );
}
